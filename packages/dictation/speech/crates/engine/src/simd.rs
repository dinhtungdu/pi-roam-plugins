//! Vectors for the kernels, one type per instruction set, chosen at run time (`level`).
//!
//! Kernels are generic over `Simd` and `#[inline(always)]`; `dispatch!` compiles each once per instruction set and
//! picks one per call. `dot` adds four products of unsigned (or, where `SIGNED`, signed) with signed bytes to each
//! 32-bit lane, exactly: no instruction set here saturates.

#![allow(clippy::missing_safety_doc)]

use std::sync::OnceLock;

pub trait Simd: Copy {
    const W: usize;
    /// Rows and vectors per row of the matrix kernels' tile.
    const ROWS: usize;
    const VECTORS: usize;
    /// `dot` takes its first bytes signed: activations are stored minus 128.
    const SIGNED: bool = false;
    type F: Copy;
    type I: Copy;
    unsafe fn splat(x: f32) -> Self::F;
    unsafe fn load(p: *const f32) -> Self::F;
    unsafe fn store(p: *mut f32, x: Self::F);
    unsafe fn add(a: Self::F, b: Self::F) -> Self::F;
    unsafe fn sub(a: Self::F, b: Self::F) -> Self::F;
    unsafe fn mul(a: Self::F, b: Self::F) -> Self::F;
    unsafe fn div(a: Self::F, b: Self::F) -> Self::F;
    /// a * b + c
    unsafe fn fma(a: Self::F, b: Self::F, c: Self::F) -> Self::F;
    unsafe fn min(a: Self::F, b: Self::F) -> Self::F;
    unsafe fn max(a: Self::F, b: Self::F) -> Self::F;
    unsafe fn abs(a: Self::F) -> Self::F;
    /// a < b ? x : y
    unsafe fn lt(a: Self::F, b: Self::F, x: Self::F, y: Self::F) -> Self::F;
    /// To the nearest, ties to even.
    unsafe fn to_int(a: Self::F) -> Self::I;
    unsafe fn to_float(a: Self::I) -> Self::F;
    /// 2^n for whole n in -126..=127.
    unsafe fn exp2i(n: Self::I) -> Self::F;
    unsafe fn izero() -> Self::I;
    unsafe fn isplat(x: i32) -> Self::I;
    unsafe fn istore(p: *mut i32, x: Self::I);
    /// acc + the sums of four products of `four`'s bytes (repeated in every lane) with the bytes at `b`.
    unsafe fn dot(acc: Self::I, four: Self::I, b: *const i8) -> Self::I;
    /// `dot` for bytes of at most 127 either side, `four`'s signed where `SMALL_SIGNED`, else plus 128.
    const SMALL_SIGNED: bool = Self::SIGNED;
    #[inline(always)]
    unsafe fn dot_small(acc: Self::I, four: Self::I, b: *const i8) -> Self::I { Self::dot(acc, four, b) }
    unsafe fn sum(a: Self::F) -> f32 {
        let mut lanes = [0f32; 16];
        Self::store(lanes.as_mut_ptr(), a);
        lanes[..Self::W].iter().sum()
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
#[allow(dead_code)] // not every architecture has every level
pub enum Level { Scalar, Avx2, Avx2Vnni, Avx512, Neon, NeonDot }

pub fn level() -> Level {
    static LEVEL: OnceLock<Level> = OnceLock::new();
    *LEVEL.get_or_init(|| {
        let limit = std::env::var("PI_SPEECH_SIMD").unwrap_or_default(); // for tests: scalar, avx2, avx2vnni, neon
        if limit == "scalar" {
            return Level::Scalar;
        }
        #[cfg(target_arch = "x86_64")]
        {
            let avx2 = is_x86_feature_detected!("avx2") && is_x86_feature_detected!("fma");
            if avx2 && limit != "avx2" {
                if limit != "avx2vnni" && is_x86_feature_detected!("avx512f") && is_x86_feature_detected!("avx512bw")
                    && is_x86_feature_detected!("avx512dq") && is_x86_feature_detected!("avx512vl") && is_x86_feature_detected!("avx512vnni") {
                    return Level::Avx512;
                }
                if is_x86_feature_detected!("avxvnni") {
                    return Level::Avx2Vnni;
                }
            }
            if avx2 {
                return Level::Avx2;
            }
        }
        #[cfg(target_arch = "aarch64")]
        {
            if limit != "neon" && std::arch::is_aarch64_feature_detected!("dotprod") {
                return Level::NeonDot;
            }
            return Level::Neon;
        }
        #[allow(unreachable_code)]
        Level::Scalar
    })
}

/// Whether this processor multiplies bytes several times as fast as floats (VNNI, ARM's dot product). Without, exact
/// products of bytes take so many steps that floats are as fast.
pub fn fast_bytes() -> bool { matches!(level(), Level::Avx2Vnni | Level::Avx512 | Level::NeonDot) }

/// `dispatch!(pub fn name(args) = generic);` where `unsafe fn generic<S: Simd>(args)` is `#[inline(always)]`.
macro_rules! dispatch {
    ($(#[$meta:meta])* $vis:vis fn $name:ident($($arg:ident: $type:ty),* $(,)?) $(-> $out:ty)? = $generic:ident) => {
        $(#[$meta])*
        #[allow(clippy::too_many_arguments, clippy::missing_safety_doc)]
        $vis unsafe fn $name($($arg: $type),*) $(-> $out)? {
            use $crate::simd::{level, Level};
            #[cfg(target_arch = "x86_64")]
            {
                #[allow(clippy::too_many_arguments)]
                #[target_feature(enable = "avx2,fma,bmi2")]
                unsafe fn avx2($($arg: $type),*) $(-> $out)? { $generic::<$crate::simd::x86::Avx2>($($arg),*) }
                #[allow(clippy::too_many_arguments)]
                #[target_feature(enable = "avx2,fma,bmi2,avxvnni")]
                unsafe fn avx2vnni($($arg: $type),*) $(-> $out)? { $generic::<$crate::simd::x86::Avx2Vnni>($($arg),*) }
                #[allow(clippy::too_many_arguments)]
                #[target_feature(enable = "avx2,fma,bmi2,avx512f,avx512bw,avx512dq,avx512vl,avx512vnni")]
                unsafe fn avx512($($arg: $type),*) $(-> $out)? { $generic::<$crate::simd::x86::Avx512>($($arg),*) }
                match level() {
                    Level::Avx2 => return avx2($($arg),*),
                    Level::Avx2Vnni => return avx2vnni($($arg),*),
                    Level::Avx512 => return avx512($($arg),*),
                    _ => {}
                }
            }
            #[cfg(target_arch = "aarch64")]
            {
                #[allow(clippy::too_many_arguments)]
                #[target_feature(enable = "neon,dotprod")]
                unsafe fn dot($($arg: $type),*) $(-> $out)? { $generic::<$crate::simd::arm::NeonDot>($($arg),*) }
                match level() {
                    Level::NeonDot => return dot($($arg),*),
                    Level::Neon => return $generic::<$crate::simd::arm::Neon>($($arg),*),
                    _ => {}
                }
            }
            let _ = level;
            let _ = Level::Scalar;
            $generic::<$crate::simd::Scalar>($($arg),*)
        }
    };
}
pub(crate) use dispatch;

#[derive(Clone, Copy)]
pub struct Scalar;

impl Simd for Scalar {
    const W: usize = 4;
    const ROWS: usize = 2;
    const VECTORS: usize = 2;
    type F = [f32; 4];
    type I = [i32; 4];
    #[inline(always)] unsafe fn splat(x: f32) -> [f32; 4] { [x; 4] }
    #[inline(always)] unsafe fn load(p: *const f32) -> [f32; 4] { p.cast::<[f32; 4]>().read_unaligned() }
    #[inline(always)] unsafe fn store(p: *mut f32, x: [f32; 4]) { p.cast::<[f32; 4]>().write_unaligned(x) }
    #[inline(always)] unsafe fn add(a: [f32; 4], b: [f32; 4]) -> [f32; 4] { std::array::from_fn(|i| a[i] + b[i]) }
    #[inline(always)] unsafe fn sub(a: [f32; 4], b: [f32; 4]) -> [f32; 4] { std::array::from_fn(|i| a[i] - b[i]) }
    #[inline(always)] unsafe fn mul(a: [f32; 4], b: [f32; 4]) -> [f32; 4] { std::array::from_fn(|i| a[i] * b[i]) }
    #[inline(always)] unsafe fn div(a: [f32; 4], b: [f32; 4]) -> [f32; 4] { std::array::from_fn(|i| a[i] / b[i]) }
    #[inline(always)] unsafe fn fma(a: [f32; 4], b: [f32; 4], c: [f32; 4]) -> [f32; 4] { std::array::from_fn(|i| a[i] * b[i] + c[i]) }
    #[inline(always)] unsafe fn min(a: [f32; 4], b: [f32; 4]) -> [f32; 4] { std::array::from_fn(|i| if a[i] < b[i] { a[i] } else { b[i] }) }
    #[inline(always)] unsafe fn max(a: [f32; 4], b: [f32; 4]) -> [f32; 4] { std::array::from_fn(|i| if a[i] > b[i] { a[i] } else { b[i] }) }
    #[inline(always)] unsafe fn abs(a: [f32; 4]) -> [f32; 4] { a.map(f32::abs) }
    #[inline(always)] unsafe fn lt(a: [f32; 4], b: [f32; 4], x: [f32; 4], y: [f32; 4]) -> [f32; 4] { std::array::from_fn(|i| if a[i] < b[i] { x[i] } else { y[i] }) }
    #[inline(always)] unsafe fn to_int(a: [f32; 4]) -> [i32; 4] { a.map(|x| x.round_ties_even() as i32) }
    #[inline(always)] unsafe fn to_float(a: [i32; 4]) -> [f32; 4] { a.map(|x| x as f32) }
    #[inline(always)] unsafe fn exp2i(n: [i32; 4]) -> [f32; 4] { n.map(|x| f32::from_bits(((x + 127) << 23) as u32)) }
    #[inline(always)] unsafe fn izero() -> [i32; 4] { [0; 4] }
    #[inline(always)] unsafe fn isplat(x: i32) -> [i32; 4] { [x; 4] }
    #[inline(always)] unsafe fn istore(p: *mut i32, x: [i32; 4]) { p.cast::<[i32; 4]>().write_unaligned(x) }
    #[inline(always)] unsafe fn dot(acc: [i32; 4], four: [i32; 4], b: *const i8) -> [i32; 4] {
        let a = four[0].to_ne_bytes();
        std::array::from_fn(|i| acc[i] + (0..4).map(|j| a[j] as i32 * *b.add(4 * i + j) as i32).sum::<i32>())
    }
}

#[cfg(target_arch = "x86_64")]
pub mod x86 {
    use super::Simd;
    use std::arch::x86_64::*;

    macro_rules! avx2 {
        ($name:ident, $dot:item $(, $small:item)?) => {
            #[derive(Clone, Copy)]
            pub struct $name;
            impl Simd for $name {
                const W: usize = 8;
                const ROWS: usize = 6;
                const VECTORS: usize = 2;
                type F = __m256;
                type I = __m256i;
                #[inline(always)] unsafe fn splat(x: f32) -> __m256 { _mm256_set1_ps(x) }
                #[inline(always)] unsafe fn load(p: *const f32) -> __m256 { _mm256_loadu_ps(p) }
                #[inline(always)] unsafe fn store(p: *mut f32, x: __m256) { _mm256_storeu_ps(p, x) }
                #[inline(always)] unsafe fn add(a: __m256, b: __m256) -> __m256 { _mm256_add_ps(a, b) }
                #[inline(always)] unsafe fn sub(a: __m256, b: __m256) -> __m256 { _mm256_sub_ps(a, b) }
                #[inline(always)] unsafe fn mul(a: __m256, b: __m256) -> __m256 { _mm256_mul_ps(a, b) }
                #[inline(always)] unsafe fn div(a: __m256, b: __m256) -> __m256 { _mm256_div_ps(a, b) }
                #[inline(always)] unsafe fn fma(a: __m256, b: __m256, c: __m256) -> __m256 { _mm256_fmadd_ps(a, b, c) }
                #[inline(always)] unsafe fn min(a: __m256, b: __m256) -> __m256 { _mm256_min_ps(a, b) }
                #[inline(always)] unsafe fn max(a: __m256, b: __m256) -> __m256 { _mm256_max_ps(a, b) }
                #[inline(always)] unsafe fn abs(a: __m256) -> __m256 { _mm256_andnot_ps(_mm256_set1_ps(-0.0), a) }
                #[inline(always)] unsafe fn lt(a: __m256, b: __m256, x: __m256, y: __m256) -> __m256 { _mm256_blendv_ps(y, x, _mm256_cmp_ps::<_CMP_LT_OQ>(a, b)) }
                #[inline(always)] unsafe fn to_int(a: __m256) -> __m256i { _mm256_cvtps_epi32(a) }
                #[inline(always)] unsafe fn to_float(a: __m256i) -> __m256 { _mm256_cvtepi32_ps(a) }
                #[inline(always)] unsafe fn exp2i(n: __m256i) -> __m256 { _mm256_castsi256_ps(_mm256_slli_epi32::<23>(_mm256_add_epi32(n, _mm256_set1_epi32(127)))) }
                #[inline(always)] unsafe fn izero() -> __m256i { _mm256_setzero_si256() }
                #[inline(always)] unsafe fn isplat(x: i32) -> __m256i { _mm256_set1_epi32(x) }
                #[inline(always)] unsafe fn istore(p: *mut i32, x: __m256i) { _mm256_storeu_si256(p.cast(), x) }
                #[inline(always)] $dot
                $(const SMALL_SIGNED: bool = true; #[inline(always)] $small)?
            }
        };
    }
    avx2!(Avx2Vnni, unsafe fn dot(acc: __m256i, four: __m256i, b: *const i8) -> __m256i {
        _mm256_dpbusd_avx_epi32(acc, four, _mm256_loadu_si256(b.cast()))
    });
    // Even and odd bytes apart: one product per 16 bits cannot saturate.
    avx2!(Avx2, unsafe fn dot(acc: __m256i, four: __m256i, b: *const i8) -> __m256i {
        let (b, one, low) = (_mm256_loadu_si256(b.cast()), _mm256_set1_epi16(1), _mm256_set1_epi16(255));
        let even = _mm256_maddubs_epi16(_mm256_and_si256(four, low), b);
        let odd = _mm256_maddubs_epi16(_mm256_andnot_si256(low, four), b);
        _mm256_add_epi32(acc, _mm256_add_epi32(_mm256_madd_epi16(even, one), _mm256_madd_epi16(odd, one)))
    }, unsafe fn dot_small(acc: __m256i, four: __m256i, b: *const i8) -> __m256i {
        // Sizes unsigned, signs moved to the other side: two products of at most 127 * 127 fit 16 bits.
        let pairs = _mm256_maddubs_epi16(_mm256_abs_epi8(four), _mm256_sign_epi8(_mm256_loadu_si256(b.cast()), four));
        _mm256_add_epi32(acc, _mm256_madd_epi16(pairs, _mm256_set1_epi16(1)))
    });

    #[derive(Clone, Copy)]
    pub struct Avx512;
    impl Simd for Avx512 {
        const W: usize = 16;
        const ROWS: usize = 12;
        const VECTORS: usize = 2;
        type F = __m512;
        type I = __m512i;
        #[inline(always)] unsafe fn splat(x: f32) -> __m512 { _mm512_set1_ps(x) }
        #[inline(always)] unsafe fn load(p: *const f32) -> __m512 { _mm512_loadu_ps(p) }
        #[inline(always)] unsafe fn store(p: *mut f32, x: __m512) { _mm512_storeu_ps(p, x) }
        #[inline(always)] unsafe fn add(a: __m512, b: __m512) -> __m512 { _mm512_add_ps(a, b) }
        #[inline(always)] unsafe fn sub(a: __m512, b: __m512) -> __m512 { _mm512_sub_ps(a, b) }
        #[inline(always)] unsafe fn mul(a: __m512, b: __m512) -> __m512 { _mm512_mul_ps(a, b) }
        #[inline(always)] unsafe fn div(a: __m512, b: __m512) -> __m512 { _mm512_div_ps(a, b) }
        #[inline(always)] unsafe fn fma(a: __m512, b: __m512, c: __m512) -> __m512 { _mm512_fmadd_ps(a, b, c) }
        #[inline(always)] unsafe fn min(a: __m512, b: __m512) -> __m512 { _mm512_min_ps(a, b) }
        #[inline(always)] unsafe fn max(a: __m512, b: __m512) -> __m512 { _mm512_max_ps(a, b) }
        #[inline(always)] unsafe fn abs(a: __m512) -> __m512 { _mm512_abs_ps(a) }
        #[inline(always)] unsafe fn lt(a: __m512, b: __m512, x: __m512, y: __m512) -> __m512 { _mm512_mask_blend_ps(_mm512_cmp_ps_mask::<_CMP_LT_OQ>(a, b), y, x) }
        #[inline(always)] unsafe fn to_int(a: __m512) -> __m512i { _mm512_cvtps_epi32(a) }
        #[inline(always)] unsafe fn to_float(a: __m512i) -> __m512 { _mm512_cvtepi32_ps(a) }
        #[inline(always)] unsafe fn exp2i(n: __m512i) -> __m512 { _mm512_castsi512_ps(_mm512_slli_epi32::<23>(_mm512_add_epi32(n, _mm512_set1_epi32(127)))) }
        #[inline(always)] unsafe fn izero() -> __m512i { _mm512_setzero_si512() }
        #[inline(always)] unsafe fn isplat(x: i32) -> __m512i { _mm512_set1_epi32(x) }
        #[inline(always)] unsafe fn istore(p: *mut i32, x: __m512i) { _mm512_storeu_si512(p.cast(), x) }
        #[inline(always)] unsafe fn dot(acc: __m512i, four: __m512i, b: *const i8) -> __m512i { _mm512_dpbusd_epi32(acc, four, _mm512_loadu_si512(b.cast())) }
    }
}

#[cfg(target_arch = "aarch64")]
pub mod arm {
    use super::Simd;
    use std::arch::aarch64::*;

    macro_rules! neon {
        ($name:ident, $dot:item) => {
            #[derive(Clone, Copy)]
            pub struct $name;
            impl Simd for $name {
                const W: usize = 4;
                const ROWS: usize = 6;
                const VECTORS: usize = 4;
                const SIGNED: bool = true;
                type F = float32x4_t;
                type I = int32x4_t;
                #[inline(always)] unsafe fn splat(x: f32) -> float32x4_t { vdupq_n_f32(x) }
                #[inline(always)] unsafe fn load(p: *const f32) -> float32x4_t { vld1q_f32(p) }
                #[inline(always)] unsafe fn store(p: *mut f32, x: float32x4_t) { vst1q_f32(p, x) }
                #[inline(always)] unsafe fn add(a: float32x4_t, b: float32x4_t) -> float32x4_t { vaddq_f32(a, b) }
                #[inline(always)] unsafe fn sub(a: float32x4_t, b: float32x4_t) -> float32x4_t { vsubq_f32(a, b) }
                #[inline(always)] unsafe fn mul(a: float32x4_t, b: float32x4_t) -> float32x4_t { vmulq_f32(a, b) }
                #[inline(always)] unsafe fn div(a: float32x4_t, b: float32x4_t) -> float32x4_t { vdivq_f32(a, b) }
                #[inline(always)] unsafe fn fma(a: float32x4_t, b: float32x4_t, c: float32x4_t) -> float32x4_t { vfmaq_f32(c, a, b) }
                #[inline(always)] unsafe fn min(a: float32x4_t, b: float32x4_t) -> float32x4_t { vminq_f32(a, b) }
                #[inline(always)] unsafe fn max(a: float32x4_t, b: float32x4_t) -> float32x4_t { vmaxq_f32(a, b) }
                #[inline(always)] unsafe fn abs(a: float32x4_t) -> float32x4_t { vabsq_f32(a) }
                #[inline(always)] unsafe fn lt(a: float32x4_t, b: float32x4_t, x: float32x4_t, y: float32x4_t) -> float32x4_t { vbslq_f32(vcltq_f32(a, b), x, y) }
                #[inline(always)] unsafe fn to_int(a: float32x4_t) -> int32x4_t { vcvtnq_s32_f32(a) }
                #[inline(always)] unsafe fn to_float(a: int32x4_t) -> float32x4_t { vcvtq_f32_s32(a) }
                #[inline(always)] unsafe fn exp2i(n: int32x4_t) -> float32x4_t { vreinterpretq_f32_s32(vshlq_n_s32::<23>(vaddq_s32(n, vdupq_n_s32(127)))) }
                #[inline(always)] unsafe fn izero() -> int32x4_t { vdupq_n_s32(0) }
                #[inline(always)] unsafe fn isplat(x: i32) -> int32x4_t { vdupq_n_s32(x) }
                #[inline(always)] unsafe fn istore(p: *mut i32, x: int32x4_t) { vst1q_s32(p, x) }
                #[inline(always)] $dot
            }
        };
    }
    // sdot through asm: its intrinsic is newer than the oldest compiler this should build with.
    neon!(NeonDot, unsafe fn dot(acc: int32x4_t, four: int32x4_t, b: *const i8) -> int32x4_t {
        let mut acc = acc;
        std::arch::asm!("sdot {0:v}.4s, {1:v}.16b, {2:v}.16b", inout(vreg) acc, in(vreg) four, in(vreg) vld1q_s8(b), options(pure, nomem, nostack, preserves_flags));
        acc
    });
    neon!(Neon, unsafe fn dot(acc: int32x4_t, four: int32x4_t, b: *const i8) -> int32x4_t {
        let (a, b) = (vreinterpretq_s8_s32(four), vld1q_s8(b));
        let (low, high) = (vmull_s8(vget_low_s8(a), vget_low_s8(b)), vmull_high_s8(a, b));
        vaddq_s32(acc, vpaddq_s32(vpaddlq_s16(low), vpaddlq_s16(high)))
    });
}
