//! Products with a constant matrix: y = x w + b, for float weights and for 8-bit ones.
//!
//! The weights are stored in panels as wide as a kernel's tile, so a product reads them once, in order. Tasks are
//! blocks of rows by a few panels; each finishes its outputs (bias, then `After`) while they are in the cache.

use crate::pool::{pool, Out};
use crate::simd::{dispatch, level, Level, Simd};
use std::sync::Mutex;

/// Zeroed memory, aligned to cache lines. Large pieces are mappings of their own: they go back to the system when
/// dropped, which an allocator need not do, and may lie in large pages.
struct Memory { ptr: *mut u8, bytes: usize, map: Option<memmap2::MmapMut> }
unsafe impl Send for Memory {}
unsafe impl Sync for Memory {}

impl Memory {
    const LARGE: usize = 1 << 20;
    fn layout(bytes: usize) -> std::alloc::Layout { std::alloc::Layout::from_size_align(bytes, 64).expect("a layout") }
    fn new(bytes: usize) -> Memory {
        let bytes = bytes.max(64);
        if bytes >= Self::LARGE {
            let mut map = memmap2::MmapMut::map_anon(bytes).expect("out of memory");
            #[cfg(target_os = "linux")]
            let _ = map.advise(memmap2::Advice::HugePage);
            return Memory { ptr: map.as_mut_ptr(), bytes, map: Some(map) };
        }
        let ptr = unsafe { std::alloc::alloc_zeroed(Self::layout(bytes)) };
        assert!(!ptr.is_null(), "out of memory");
        Memory { ptr, bytes, map: None }
    }
}
impl Drop for Memory {
    fn drop(&mut self) {
        if self.map.is_none() { unsafe { std::alloc::dealloc(self.ptr, Self::layout(self.bytes)) } }
    }
}

/// Memory between uses: fresh pages cost time that a sentence's many buffers would pay again and again.
static SPARE: Mutex<Vec<Memory>> = Mutex::new(Vec::new());
/// Larger pieces are not kept: only long utterances need them.
const MOST_SPARE: usize = 32 << 20;

/// Gives the spare buffers back to the system.
pub fn drop_spares() { SPARE.lock().unwrap_or_else(|p| p.into_inner()).clear(); }

/// Numbers aligned to cache lines. Outputs of products must be: a panel's outputs then have cache lines of their own,
/// where neighbours on two cores would otherwise take one from each other for every row.
pub struct Aligned<T: Copy> { memory: Option<Memory>, len: usize, keep: bool, of: std::marker::PhantomData<T> }

impl<T: Copy> Aligned<T> {
    pub fn zeroed(len: usize) -> Self {
        Aligned { memory: Some(Memory::new(len * std::mem::size_of::<T>())), len, keep: false, of: std::marker::PhantomData }
    }
    /// Any numbers: for what is written before it is read. Its memory is kept for the next one.
    pub fn any(len: usize) -> Self {
        let bytes = (len * std::mem::size_of::<T>()).max(64);
        let mut spare = SPARE.lock().unwrap_or_else(|p| p.into_inner());
        let fits = (0..spare.len()).filter(|i| (bytes..=8 * bytes + (1 << 16)).contains(&spare[*i].bytes)).min_by_key(|i| spare[*i].bytes);
        let memory = fits.map(|i| spare.swap_remove(i));
        drop(spare);
        let memory = memory.unwrap_or_else(|| Memory::new(if bytes < MOST_SPARE { bytes.next_power_of_two() } else { bytes }));
        Aligned { memory: Some(memory), len, keep: true, of: std::marker::PhantomData }
    }
    pub fn of(x: &[T]) -> Self {
        let mut out = Self::any(x.len());
        out.copy_from_slice(x);
        out
    }
    /// At least `len` long; what it held is lost if it grows.
    pub fn grow(&mut self, len: usize) {
        if self.len < len { *self = Self::any(len); }
    }
    fn ptr(&self) -> *mut T { self.memory.as_ref().map_or(std::ptr::NonNull::dangling().as_ptr(), |m| m.ptr.cast()) }
}
impl<T: Copy> Default for Aligned<T> {
    fn default() -> Self { Self::any(0) }
}
impl<T: Copy> Drop for Aligned<T> {
    fn drop(&mut self) {
        if let Some(memory) = self.memory.take().filter(|m| self.keep && m.bytes <= MOST_SPARE) {
            SPARE.lock().unwrap_or_else(|p| p.into_inner()).push(memory);
        }
    }
}
impl<T: Copy> std::ops::Deref for Aligned<T> {
    type Target = [T];
    fn deref(&self) -> &[T] { unsafe { std::slice::from_raw_parts(self.ptr(), self.len) } }
}
impl<T: Copy> std::ops::DerefMut for Aligned<T> {
    fn deref_mut(&mut self) -> &mut [T] { unsafe { std::slice::from_raw_parts_mut(self.ptr(), self.len) } }
}

/// What becomes of a product's outputs, bias added.
#[derive(Clone, Copy)]
pub enum After<'a> {
    Store,
    /// Changed in place first; called with many at a time, in no order, some of them padding.
    Map(&'a (dyn Fn(&mut [f32]) + Sync)),
    /// Added, times this, to what is there.
    Onto(f32),
}

#[inline(always)]
unsafe fn put_v<S: Simd>(tile: *const f32, width: usize, rows: usize, take: usize, y: *mut f32, stride: usize, onto: f32) {
    let by = S::splat(onto);
    for r in 0..rows {
        let (from, to) = (tile.add(r * width), y.add(r * stride));
        let mut o = 0;
        while o + S::W <= take {
            let x = S::load(from.add(o));
            S::store(to.add(o), if onto == 0.0 { x } else { S::fma(x, by, S::load(to.add(o))) });
            o += S::W;
        }
        while o < take { *to.add(o) = *from.add(o) * if onto == 0.0 { 1.0 } else { onto } + if onto == 0.0 { 0.0 } else { *to.add(o) }; o += 1; }
    }
}
dispatch!(fn put(tile: *const f32, width: usize, rows: usize, take: usize, y: *mut f32, stride: usize, onto: f32) = put_v);

/// Finishes the tile of `rows` rows at `y`.
unsafe fn finish(after: After, tile: &mut [f32], width: usize, rows: usize, take: usize, y: *mut f32, stride: usize) {
    if let After::Map(change) = after { change(tile); }
    put(tile.as_ptr(), width, rows, take, y, stride, if let After::Onto(by) = after { by } else { 0.0 });
}

#[inline(always)]
unsafe fn add_bias_v<S: Simd>(tile: *mut f32, width: usize, rows: usize, bias: *const f32) {
    for r in 0..rows {
        let mut o = 0;
        while o < width { let at = tile.add(r * width + o); S::store(at, S::add(S::load(at), S::load(bias.add(o)))); o += S::W; }
    }
}
dispatch!(fn add_bias(tile: *mut f32, width: usize, rows: usize, bias: *const f32) = add_bias_v);

/// (rows, columns) of this processor's kernel tile.
pub fn tile() -> (usize, usize) {
    match level() {
        Level::Scalar => (2, 8),
        Level::Avx512 => (12, 32),
        _ => (6, 16),
    }
}

#[inline(always)]
unsafe fn tile_f32<S: Simd, const R: usize, const V: usize>(depth: usize, a: *const f32, stride: usize, b: *const f32,
                                                             c: *mut f32, c_stride: usize, first: bool) {
    let mut acc = [[S::splat(0.0); V]; R];
    if !first {
        for (r, row) in acc.iter_mut().enumerate() {
            for (v, x) in row.iter_mut().enumerate() { *x = S::load(c.add(r * c_stride + v * S::W)); }
        }
    }
    let (mut a, mut b) = (a, b);
    for _ in 0..depth {
        let columns: [S::F; V] = std::array::from_fn(|v| S::load(b.add(v * S::W)));
        for (r, row) in acc.iter_mut().enumerate() {
            let x = S::splat(*a.add(r * stride));
            for (v, y) in row.iter_mut().enumerate() { *y = S::fma(x, columns[v], *y); }
        }
        a = a.add(1);
        b = b.add(V * S::W);
    }
    for (r, row) in acc.iter().enumerate() {
        for (v, x) in row.iter().enumerate() { S::store(c.add(r * c_stride + v * S::W), *x); }
    }
}

macro_rules! by_rows {
    ($rows:expr, $tile:ident, $S:ident, $args:tt) => {
        match ($S::VECTORS, $rows) {
            (2, 1) => $tile::<$S, 1, 2> $args, (2, 2) => $tile::<$S, 2, 2> $args, (2, 3) => $tile::<$S, 3, 2> $args,
            (2, 4) => $tile::<$S, 4, 2> $args, (2, 5) => $tile::<$S, 5, 2> $args, (2, 6) => $tile::<$S, 6, 2> $args,
            (2, 7) => $tile::<$S, 7, 2> $args, (2, 8) => $tile::<$S, 8, 2> $args, (2, 9) => $tile::<$S, 9, 2> $args,
            (2, 10) => $tile::<$S, 10, 2> $args, (2, 11) => $tile::<$S, 11, 2> $args, (2, 12) => $tile::<$S, 12, 2> $args,
            (4, 1) => $tile::<$S, 1, 4> $args, (4, 2) => $tile::<$S, 2, 4> $args, (4, 3) => $tile::<$S, 3, 4> $args,
            (4, 4) => $tile::<$S, 4, 4> $args, (4, 5) => $tile::<$S, 5, 4> $args, (4, 6) => $tile::<$S, 6, 4> $args,
            _ => unreachable!(),
        }
    };
}

/// c[rows][columns] (+)= a[rows][depth] * one panel, for any number of rows.
#[inline(always)]
unsafe fn panel_f32<S: Simd>(rows: usize, depth: usize, a: *const f32, stride: usize, b: *const f32, c: *mut f32, c_stride: usize, first: bool) {
    let mut row = 0;
    while row < rows {
        let n = (rows - row).min(S::ROWS);
        by_rows!(n, tile_f32, S, (depth, a.add(row * stride), stride, b, c.add(row * c_stride), c_stride, first));
        row += n;
    }
}
dispatch!(pub fn mul_panel_f32(rows: usize, depth: usize, a: *const f32, stride: usize, b: *const f32, c: *mut f32, c_stride: usize, first: bool) = panel_f32);

#[inline(always)]
unsafe fn tile_i8<S: Simd, const R: usize, const V: usize>(fours: usize, a: *const u8, stride: usize, b: *const i8, c: *mut i32, c_stride: usize) {
    let mut acc = [[S::izero(); V]; R];
    let (mut a, mut b) = (a, b);
    for _ in 0..fours {
        for (r, row) in acc.iter_mut().enumerate() {
            let x = S::isplat(a.add(r * stride).cast::<i32>().read_unaligned());
            for (v, y) in row.iter_mut().enumerate() { *y = S::dot(*y, x, b.add(v * S::W * 4)); }
        }
        a = a.add(4);
        b = b.add(V * S::W * 4);
    }
    for (r, row) in acc.iter().enumerate() {
        for (v, x) in row.iter().enumerate() { S::istore(c.add(r * c_stride + v * S::W), *x); }
    }
}
#[inline(always)]
unsafe fn panel_i8<S: Simd>(rows: usize, fours: usize, a: *const u8, stride: usize, b: *const i8, c: *mut i32, c_stride: usize) {
    let mut row = 0;
    while row < rows {
        let n = (rows - row).min(S::ROWS);
        by_rows!(n, tile_i8, S, (fours, a.add(row * stride), stride, b, c.add(row * c_stride), c_stride));
        row += n;
    }
}
dispatch!(fn mul_panel_i8(rows: usize, fours: usize, a: *const u8, stride: usize, b: *const i8, c: *mut i32, c_stride: usize) = panel_i8);

/// Rows a kernel finishes at a time, so their outputs stay in the first-level cache: a multiple of every tile's rows.
const BLOCK: usize = 48;

/// How the work splits into tasks of at least `grain` products each: (rows, panels) of a task. A panel is read once for
/// all rows where that leaves enough tasks to go around.
fn split(rows: usize, panels: usize, per_panel: usize, grain: usize) -> (usize, usize) {
    let wanted = 4 * pool().threads;
    let rows_each = if panels >= wanted { rows } else {
        rows.div_ceil(wanted.div_ceil(panels)).max(grain / per_panel.max(1)).next_multiple_of(BLOCK / 4)
    };
    let rows_each = rows_each.clamp(1, rows.max(1));
    (rows_each, (grain / (rows_each * per_panel).max(1)).clamp(1, panels.max(1)))
}

/// y = x w + bias with float weights.
pub struct Linear {
    pub inputs: usize,
    pub outputs: usize,
    panels: Aligned<f32>,
    bias: Aligned<f32>, // padded to whole panels
}

/// Depth of the blocks a panel is cut into, so that one (16 KB) stays in the first-level cache over the rows, also in a
/// slow core's 32 KB.
const DEPTH: usize = 256;

impl Linear {
    /// `weight(input, output)`.
    pub fn new(inputs: usize, outputs: usize, weight: impl Fn(usize, usize) -> f32 + Sync, bias: Option<&[f32]>) -> Linear {
        let width = tile().1;
        let count = outputs.div_ceil(width);
        let mut panels = Aligned::zeroed(count * width * inputs);
        let out = Out::new(&mut panels);
        pool().run(count, &|p| {
            let panel = unsafe { out.slice(p * width * inputs, width * inputs) };
            for (i, row) in panel.chunks_exact_mut(width).enumerate() {
                for (o, x) in row.iter_mut().enumerate().take(outputs - p * width) { *x = weight(i, p * width + o); }
            }
        });
        let mut padded = Aligned::zeroed(count * width);
        if let Some(bias) = bias { padded[..outputs].copy_from_slice(bias); }
        Linear { inputs, outputs, panels, bias: padded }
    }

    /// `x`: rows of inputs, `y`: rows of outputs.
    pub fn apply(&self, rows: usize, x: &[f32], y: &mut [f32], after: After) {
        let (width, inputs) = (tile().1, self.inputs);
        let count = self.outputs.div_ceil(width);
        assert!(x.len() >= rows * inputs && y.len() >= rows * self.outputs);
        let (rows_each, panels_each) = split(rows, count, inputs * width, 1 << 19);
        let (row_tasks, panel_tasks) = (rows.div_ceil(rows_each), count.div_ceil(panels_each));
        let out = Out::new(y);
        pool().run(row_tasks * panel_tasks, &|task| unsafe {
            let (from, first) = (task % row_tasks * rows_each, task / row_tasks * panels_each);
            let mut tile = [0f32; BLOCK * 32];
            for p in first..(first + panels_each).min(count) {
                for block in (from..(from + rows_each).min(rows)).step_by(BLOCK) {
                    let rows = BLOCK.min((from + rows_each).min(rows) - block);
                    for depth in (0..inputs).step_by(DEPTH) {
                        mul_panel_f32(rows, DEPTH.min(inputs - depth), x.as_ptr().add(block * inputs + depth), inputs,
                                      self.panels.as_ptr().add((p * inputs + depth) * width), tile.as_mut_ptr(), width, depth == 0);
                    }
                    let take = width.min(self.outputs - p * width);
                    add_bias(tile.as_mut_ptr(), width, rows, self.bias.as_ptr().add(p * width));
                    finish(after, &mut tile[..rows * width], width, rows, take, out.at(block * self.outputs + p * width), self.outputs);
                }
            }
        });
    }
}

#[inline(always)]
unsafe fn range<S: Simd>(x: *const f32, n: usize, out: *mut f32) {
    let (mut low, mut high, mut i) = (S::splat(0.0), S::splat(0.0), 0);
    while i + S::W <= n { let v = S::load(x.add(i)); low = S::min(low, v); high = S::max(high, v); i += S::W; }
    let (mut l, mut h) = ([0f32; 16], [0f32; 16]);
    S::store(l.as_mut_ptr(), low);
    S::store(h.as_mut_ptr(), high);
    let (mut a, mut b) = (0f32, 0f32);
    for k in 0..S::W { a = a.min(l[k]); b = b.max(h[k]); }
    while i < n { a = a.min(*x.add(i)); b = b.max(*x.add(i)); i += 1; }
    *out = a;
    *out.add(1) = b;
}
dispatch!(fn find_range(x: *const f32, n: usize, out: *mut f32) = range);

#[inline(always)]
unsafe fn quantize<S: Simd>(x: *const f32, n: usize, scale: f32, zero: i32, out: *mut u8) -> i32 {
    let flip = if S::SIGNED { 128u8 } else { 0 };
    let (by, zero_v, most) = (S::splat(scale), S::splat(zero as f32), S::splat(255.0));
    let (mut i, mut sum) = (0, 0i32);
    while i + 32 <= n {
        let mut lanes = [0i32; 32];
        for v in (0..32).step_by(S::W) {
            let q = S::add(S::to_float(S::to_int(S::div(S::load(x.add(i + v)), by))), zero_v);
            S::istore(lanes.as_mut_ptr().add(v), S::to_int(S::min(S::max(q, S::splat(0.0)), most)));
        }
        let line = &mut *out.add(i).cast::<[u8; 32]>();
        for (y, q) in line.iter_mut().zip(&lanes) { *y = *q as u8 ^ flip; }
        sum += lanes.iter().sum::<i32>();
        i += 32;
    }
    while i < n {
        let q = ((*x.add(i) / scale).round_ties_even() as i32 + zero).clamp(0, 255);
        sum += q;
        *out.add(i) = q as u8 ^ flip;
        i += 1;
    }
    sum
}
dispatch!(fn quantize_row(x: *const f32, n: usize, scale: f32, zero: i32, out: *mut u8) -> i32 = quantize);

/// The scale and zero point of numbers between these (and 0).
fn quantization(low: f32, high: f32) -> (f32, i32) {
    let scale = if low == high { 1.0 } else { (high - low) / 255.0 };
    (scale, (0.0 - low / scale).clamp(0.0, 255.0).round_ties_even() as i32)
}

/// y = x w + bias with float weights, computed in 8 bits: the weights are rounded when loaded (a scale for each output),
/// the inputs as they come (a scale and zero point for each row). Close to `Linear`, not the same.
pub struct Rounded {
    pub inputs: usize,
    pub outputs: usize,
    panels: Aligned<i8>,
    sums: Aligned<i32>, // of each output's weights
    scales: Aligned<f32>,
    bias: Aligned<f32>,
}

#[inline(always)]
unsafe fn finish_rounded_v<S: Simd>(width: usize, dots: *const i32, sums: *const i32, zero: i32, scale: f32, scales: *const f32, bias: *const f32, out: *mut f32) {
    for o in 0..width { *out.add(o) = (*dots.add(o) - zero * *sums.add(o)) as f32 * (scale * *scales.add(o)) + *bias.add(o); }
}
dispatch!(fn finish_rounded(width: usize, dots: *const i32, sums: *const i32, zero: i32, scale: f32, scales: *const f32, bias: *const f32, out: *mut f32) = finish_rounded_v);

impl Rounded {
    pub fn new(inputs: usize, outputs: usize, weight: impl Fn(usize, usize) -> f32 + Sync, bias: Option<&[f32]>) -> Rounded {
        let width = tile().1;
        let (count, fours) = (outputs.div_ceil(width), inputs.div_ceil(4));
        let (mut panels, mut sums, mut scales) = (Aligned::zeroed(count * width * fours * 4), Aligned::zeroed(count * width), Aligned::zeroed(count * width));
        let (out, so, sc) = (Out::new(&mut panels), Out::new(&mut sums), Out::new(&mut scales));
        pool().run(count, &|p| {
            let (panel, sums, scales) = unsafe { (out.slice(p * width * fours * 4, width * fours * 4), so.slice(p * width, width), sc.slice(p * width, width)) };
            for o in 0..width.min(outputs - p * width) {
                let most = (0..inputs).map(|i| weight(i, p * width + o).abs()).fold(1e-12f32, f32::max);
                scales[o] = most / 127.0;
                for i in 0..inputs {
                    let w = (weight(i, p * width + o) / scales[o]).round_ties_even() as i8;
                    panel[(i / 4 * width + o) * 4 + i % 4] = w;
                    sums[o] += w as i32;
                }
            }
        });
        let mut padded = Aligned::zeroed(count * width);
        if let Some(bias) = bias { padded[..outputs].copy_from_slice(bias); }
        Rounded { inputs, outputs, panels, sums, scales, bias: padded }
    }

    pub fn apply(&self, rows: usize, x: &[f32], y: &mut [f32], after: After) {
        let width = tile().1;
        let (count, fours, stride) = (self.outputs.div_ceil(width), self.inputs.div_ceil(4), self.inputs.next_multiple_of(4));
        let (mut data, mut how) = (Aligned::<u8>::any(rows * stride + 4), Aligned::<(f32, i32)>::any(rows));
        let (d, h) = (Out::new(&mut data), Out::new(&mut how));
        pool().run(rows.div_ceil(8), &|t| for r in t * 8..((t + 1) * 8).min(rows) { unsafe {
            let (row, line) = (&x[r * self.inputs..][..self.inputs], d.slice(r * stride, stride));
            let mut ends = [0f32; 2];
            find_range(row.as_ptr(), row.len(), ends.as_mut_ptr());
            let (scale, zero) = quantization(ends[0], ends[1]);
            quantize_row(row.as_ptr(), self.inputs, scale, zero, line.as_mut_ptr());
            h.slice(r, 1)[0] = (scale, zero);
        } });
        let signed = matches!(level(), Level::Neon | Level::NeonDot) as i32 * 128;
        let (rows_each, panels_each) = split(rows, count, self.inputs * width, 1 << 20);
        let (row_tasks, panel_tasks) = (rows.div_ceil(rows_each), count.div_ceil(panels_each));
        let out = Out::new(y);
        pool().run(row_tasks * panel_tasks, &|task| unsafe {
            let (from, first) = (task % row_tasks * rows_each, task / row_tasks * panels_each);
            let (mut tile, mut values) = ([0i32; BLOCK * 32], [0f32; BLOCK * 32]);
            for p in first..(first + panels_each).min(count) { for block in (from..(from + rows_each).min(rows)).step_by(BLOCK) {
                let rows = BLOCK.min((from + rows_each).min(rows) - block);
                mul_panel_i8(rows, fours, data.as_ptr().add(block * stride), stride, self.panels.as_ptr().add(p * width * fours * 4), tile.as_mut_ptr(), width);
                for r in 0..rows {
                    let (scale, zero) = how[block + r];
                    finish_rounded(width, tile.as_ptr().add(r * width), self.sums.as_ptr().add(p * width), zero - signed, scale, self.scales.as_ptr().add(p * width), self.bias.as_ptr().add(p * width), values.as_mut_ptr().add(r * width));
                }
                let take = width.min(self.outputs - p * width);
                finish(after, &mut values[..rows * width], width, rows, take, out.at(block * self.outputs + p * width), self.outputs);
            } }
        });
    }
}

/// Numbers of a block of 8-bit weights, or of inputs, that share a scale.
pub const BLOCK_OF: usize = 32;

/// Rows of inputs as signed bytes, each row with a scale of its own (its largest is 127).
pub struct Bytes { data: Aligned<u8>, scales: Aligned<f32>, columns: usize }

#[inline(always)]
unsafe fn to_bytes_v<S: Simd>(x: *const f32, n: usize, out: *mut u8) -> f32 {
    let flip = if S::SMALL_SIGNED { 0u8 } else { 128 };
    let mut most = S::splat(0.0);
    for i in (0..n).step_by(S::W) { most = S::max(most, S::abs(S::load(x.add(i)))); }
    let mut lanes = [0f32; 16];
    S::store(lanes.as_mut_ptr(), most);
    let scale = lanes[..S::W].iter().fold(0f32, |a, b| a.max(*b)) / 127.0;
    let by = S::splat(if scale > 0.0 { 1.0 / scale } else { 0.0 });
    for block in (0..n).step_by(BLOCK_OF) {
        let mut whole = [0i32; BLOCK_OF];
        for v in (0..BLOCK_OF).step_by(S::W) { S::istore(whole.as_mut_ptr().add(v), S::to_int(S::mul(S::load(x.add(block + v)), by))); }
        let line = &mut *out.add(block).cast::<[u8; BLOCK_OF]>();
        for (y, q) in line.iter_mut().zip(&whole) { *y = (*q as u8).wrapping_add(flip); }
    }
    scale
}
dispatch!(fn to_bytes(x: *const f32, n: usize, out: *mut u8) -> f32 = to_bytes_v);

impl Bytes {
    pub fn new(rows: usize, columns: usize, x: &[f32]) -> Bytes {
        assert!(columns % BLOCK_OF == 0 && x.len() >= rows * columns);
        let (mut data, mut scales) = (Aligned::any(rows * columns), Aligned::any(rows));
        let (d, s) = (Out::new(&mut data), Out::new(&mut scales));
        pool().run(rows.div_ceil(4), &|t| for row in t * 4..((t + 1) * 4).min(rows) {
            unsafe { *s.at(row) = to_bytes(x[row * columns..].as_ptr(), columns, d.at(row * columns)) }
        });
        Bytes { data, scales, columns }
    }
}

/// y = x w + bias with weights of 8 bits where each 32 inputs of an output share a scale: ggml's Q8_0, laid out for
/// products of a few rows with 16 outputs at once. The scales then cost next to nothing. The inputs have one scale a row.
pub struct Blocks {
    pub inputs: usize,
    pub outputs: usize,
    panels: Aligned<i8>,
    scales: Aligned<f32>,   // [panel][block][output]
    offsets: Aligned<f32>,  // of each output: what inputs stored plus 128 add too much, negative
    bias: Aligned<f32>,
}

#[inline(always)]
#[allow(clippy::too_many_arguments)]
unsafe fn tile_blocks<S: Simd, const R: usize, const V: usize>(blocks: usize, a: *const u8, stride: usize, a_scales: *const f32, b: *const i8,
                                                                b_scales: *const f32, offsets: *const f32, c: *mut f32, c_stride: usize) {
    let mut sums = [[S::splat(0.0); V]; R];
    let (mut a, mut b, mut b_scales) = (a, b, b_scales);
    for _ in 0..blocks {
        let mut acc = [[S::izero(); V]; R];
        for _ in 0..BLOCK_OF / 4 {
            for (r, row) in acc.iter_mut().enumerate() {
                let x = S::isplat(a.add(r * stride).cast::<i32>().read_unaligned());
                for (v, y) in row.iter_mut().enumerate() { *y = S::dot_small(*y, x, b.add(v * S::W * 4)); }
            }
            a = a.add(4);
            b = b.add(V * S::W * 4);
        }
        for (r, row) in acc.iter().enumerate() {
            for (v, y) in row.iter().enumerate() { sums[r][v] = S::fma(S::load(b_scales.add(v * S::W)), S::to_float(*y), sums[r][v]); }
        }
        b_scales = b_scales.add(V * S::W);
    }
    for (r, row) in sums.iter().enumerate() {
        let by = S::splat(*a_scales.add(r));
        for (v, x) in row.iter().enumerate() {
            let x = if S::SMALL_SIGNED { *x } else { S::add(*x, S::load(offsets.add(v * S::W))) };
            S::store(c.add(r * c_stride + v * S::W), S::mul(x, by));
        }
    }
}
#[inline(always)]
#[allow(clippy::too_many_arguments)]
unsafe fn panel_blocks<S: Simd>(rows: usize, blocks: usize, a: *const u8, stride: usize, a_scales: *const f32, b: *const i8, b_scales: *const f32,
                                offsets: *const f32, c: *mut f32, c_stride: usize) {
    let mut row = 0;
    while row < rows {
        let n = (rows - row).min(S::ROWS);
        by_rows!(n, tile_blocks, S, (blocks, a.add(row * stride), stride, a_scales.add(row), b, b_scales, offsets, c.add(row * c_stride), c_stride));
        row += n;
    }
}
dispatch!(fn mul_panel_blocks(rows: usize, blocks: usize, a: *const u8, stride: usize, a_scales: *const f32, b: *const i8, b_scales: *const f32,
                              offsets: *const f32, c: *mut f32, c_stride: usize) = panel_blocks);

impl Blocks {
    /// `block(output, block, bytes)` writes the block's 32 weights and returns their scale.
    pub fn new(inputs: usize, outputs: usize, block: &(dyn Fn(usize, usize, &mut [i8; BLOCK_OF]) -> f32 + Sync), bias: Option<&[f32]>) -> Blocks {
        assert!(inputs % BLOCK_OF == 0);
        let (width, blocks) = (tile().1, inputs / BLOCK_OF);
        let count = outputs.div_ceil(width);
        let (mut panels, mut scales, mut offsets) = (Aligned::zeroed(count * width * inputs), Aligned::zeroed(count * width * blocks), Aligned::zeroed(count * width));
        let (p_out, s_out, o_out) = (Out::new(&mut panels), Out::new(&mut scales), Out::new(&mut offsets));
        pool().run(count, &|p| {
            let (panel, scales, offsets) = unsafe { (p_out.slice(p * width * inputs, width * inputs), s_out.slice(p * width * blocks, width * blocks), o_out.slice(p * width, width)) };
            let mut bytes = [0i8; BLOCK_OF];
            for o in 0..width.min(outputs - p * width) {
                for b in 0..blocks {
                    scales[b * width + o] = block(p * width + o, b, &mut bytes);
                    offsets[o] -= scales[b * width + o] * (128 * bytes.iter().map(|x| *x as i32).sum::<i32>()) as f32;
                    for (i, x) in bytes.iter().enumerate() { panel[((b * BLOCK_OF + i) / 4 * width + o) * 4 + i % 4] = *x; }
                }
            }
        });
        let mut padded = Aligned::zeroed(count * width);
        if let Some(bias) = bias { padded[..outputs].copy_from_slice(bias); }
        Blocks { inputs, outputs, panels, scales, offsets, bias: padded }
    }

    /// From float weights, rounded as ggml rounds them.
    pub fn round(inputs: usize, outputs: usize, weight: &(dyn Fn(usize, usize) -> f32 + Sync), bias: Option<&[f32]>) -> Blocks {
        Blocks::new(inputs, outputs, &|o, b, bytes| {
            let values: [f32; BLOCK_OF] = std::array::from_fn(|i| weight(b * BLOCK_OF + i, o));
            let scale = values.iter().fold(0f32, |a, x| a.max(x.abs())) / 127.0;
            for (y, x) in bytes.iter_mut().zip(values) { *y = if scale > 0.0 { (x / scale).round() as i8 } else { 0 }; }
            scale
        }, bias)
    }

    pub fn apply(&self, rows: usize, x: &Bytes, y: &mut [f32], after: After) {
        let (width, blocks) = (tile().1, self.inputs / BLOCK_OF);
        let count = self.outputs.div_ceil(width);
        assert!(x.columns == self.inputs && x.data.len() >= rows * self.inputs && y.len() >= rows * self.outputs);
        let (rows_each, panels_each) = split(rows, count, self.inputs * width, 1 << 20);
        let (row_tasks, panel_tasks) = (rows.div_ceil(rows_each), count.div_ceil(panels_each));
        let out = Out::new(y);
        pool().run(row_tasks * panel_tasks, &|task| unsafe {
            let (from, first) = (task % row_tasks * rows_each, task / row_tasks * panels_each);
            let mut tile = [0f32; BLOCK * 32];
            for p in first..(first + panels_each).min(count) {
                for block in (from..(from + rows_each).min(rows)).step_by(BLOCK) {
                    let rows = BLOCK.min((from + rows_each).min(rows) - block);
                    mul_panel_blocks(rows, blocks, x.data.as_ptr().add(block * self.inputs), self.inputs, x.scales.as_ptr().add(block),
                                     self.panels.as_ptr().add(p * width * self.inputs), self.scales.as_ptr().add(p * width * blocks),
                                     self.offsets.as_ptr().add(p * width), tile.as_mut_ptr(), width);
                    let take = width.min(self.outputs - p * width);
                    add_bias(tile.as_mut_ptr(), width, rows, self.bias.as_ptr().add(p * width));
                    finish(after, &mut tile[..rows * width], width, rows, take, out.at(block * self.outputs + p * width), self.outputs);
                }
            }
        });
    }
}

/// A float product at one of two precisions.
pub enum Product { Full(Linear), Rounded(Rounded) }

impl Product {
    pub fn new(rounded: bool, inputs: usize, outputs: usize, weight: impl Fn(usize, usize) -> f32 + Sync, bias: Option<&[f32]>) -> Product {
        if rounded { Product::Rounded(Rounded::new(inputs, outputs, weight, bias)) } else { Product::Full(Linear::new(inputs, outputs, weight, bias)) }
    }
    pub fn outputs(&self) -> usize { match self { Product::Full(p) => p.outputs, Product::Rounded(p) => p.outputs } }
    pub fn apply(&self, rows: usize, x: &[f32], y: &mut [f32], after: After) {
        match self { Product::Full(p) => p.apply(rows, x, y, after), Product::Rounded(p) => p.apply(rows, x, y, after) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Random(u64);
    impl Random {
        fn next(&mut self) -> u64 { self.0 ^= self.0 << 13; self.0 ^= self.0 >> 7; self.0 ^= self.0 << 17; self.0 }
        fn float(&mut self) -> f32 { (self.next() % 20001) as f32 / 10000.0 - 1.0 }
    }

    #[test]
    fn float_product_matches_the_definition() {
        let mut random = Random(7);
        for (rows, inputs, outputs) in [(1, 1, 1), (7, 5, 3), (13, 600, 33), (100, 64, 144)] {
            let w: Vec<f32> = (0..inputs * outputs).map(|_| random.float()).collect();
            let b: Vec<f32> = (0..outputs).map(|_| random.float()).collect();
            let x: Vec<f32> = (0..rows * inputs).map(|_| random.float()).collect();
            let mut y = vec![0f32; rows * outputs];
            Linear::new(inputs, outputs, |i, o| w[i * outputs + o], Some(&b)).apply(rows, &x, &mut y, After::Map(&|v| v.iter_mut().for_each(|v| *v *= 2.0)));
            for r in 0..rows { for o in 0..outputs {
                let want = 2.0 * ((0..inputs).map(|i| x[r * inputs + i] as f64 * w[i * outputs + o] as f64).sum::<f64>() + b[o] as f64);
                assert!((y[r * outputs + o] as f64 - want).abs() < 1e-3, "{rows}x{inputs}x{outputs}");
            } }
        }
    }

    #[test]
    fn rounded_product_is_close() {
        let mut random = Random(11);
        for (rows, inputs, outputs) in [(1, 5, 3), (13, 602, 33), (50, 512, 144)] {
            let w: Vec<f32> = (0..inputs * outputs).map(|_| random.float()).collect();
            let x: Vec<f32> = (0..rows * inputs).map(|_| random.float()).collect();
            let (mut full, mut rounded) = (vec![0f32; rows * outputs], vec![0f32; rows * outputs]);
            let bias = vec![0.5; outputs];
            Linear::new(inputs, outputs, |i, o| w[i * outputs + o], Some(&bias)).apply(rows, &x, &mut full, After::Store);
            Rounded::new(inputs, outputs, |i, o| w[i * outputs + o], Some(&bias)).apply(rows, &x, &mut rounded, After::Store);
            // Each product is off by at most half a step of either side: together like a random walk.
            let most = 4.0 * (inputs as f32).sqrt() * (1.0 / 127.0 + 2.0 / 255.0) / 2.0;
            for (a, b) in full.iter().zip(&rounded) { assert!((a - b).abs() < most, "{rows}x{inputs}x{outputs}: {a} {b}"); }
        }
    }

    #[test]
    fn product_of_blocks_matches_the_definition() {
        let mut random = Random(13);
        for (rows, inputs, outputs) in [(1, 32, 1), (7, 96, 3), (13, 640, 33), (50, 1024, 144)] {
            for extreme in [false, true] {
                let mut value = || if extreme { [-1.0, 1.0][(random.next() % 2) as usize] } else { random.float() };
                let w: Vec<f32> = (0..inputs * outputs).map(|_| value()).collect();
                let x: Vec<f32> = (0..rows * inputs).map(|_| value()).collect();
                let mut y = vec![0f32; rows * outputs];
                Blocks::round(inputs, outputs, &|i, o| w[i * outputs + o], None).apply(rows, &Bytes::new(rows, inputs, &x), &mut y, After::Store);
                let bytes = |v: &[f32], even: bool| { let s = v.iter().fold(0f32, |a, x| a.max(x.abs())) / 127.0; (s, v.iter().map(|x| if even { (x * (1.0 / s)).round_ties_even() } else { (x / s).round() } as i32).collect::<Vec<_>>()) };
                for r in 0..rows { let (sx, line) = bytes(&x[r * inputs..][..inputs], true); for o in 0..outputs {
                    let want: f64 = (0..inputs / 32).map(|b| {
                        let qx = &line[b * 32..][..32];
                        let column: Vec<f32> = (0..32).map(|i| w[(b * 32 + i) * outputs + o]).collect();
                        let (sw, qw) = bytes(&column, false);
                        sx as f64 * sw as f64 * qx.iter().zip(&qw).map(|(a, b)| a * b).sum::<i32>() as f64
                    }).sum();
                    assert!((y[r * outputs + o] as f64 - want).abs() < 2e-3, "{rows}x{inputs}x{outputs} {extreme}: {} {want}", y[r * outputs + o]);
                } }
            }
        }
    }
}

#[cfg(test)]
mod speed {
    use super::*;
    use std::time::Instant;

    fn median(mut run: impl FnMut()) -> (f64, f64) {
        let mut times: Vec<f64> = (0..12).map(|_| {
            std::thread::sleep(std::time::Duration::from_millis(150));
            let start = Instant::now();
            run();
            start.elapsed().as_secs_f64() * 1e3
        }).collect();
        times.sort_by(f64::total_cmp);
        (times[6], times[0])
    }

    /// cargo test --release speed -- --ignored --nocapture
    #[test]
    #[ignore = "needs PI_SPEECH_MEASURE"]
    fn speed() {
        needs!("PI_SPEECH_MEASURE");
        let threads = pool().threads;
        {
            let _s = pool().session();
            let start = Instant::now();
            for _ in 0..10000 { pool().run(threads * 2, &|_| {}); }
            println!("a section with nothing to do: {:.2} us", start.elapsed().as_secs_f64() * 100.0);
        }
        for (tasks, repeat) in [(128, 84), (128 * 84, 1)] {
            let width = tile().1;
            let (_, best) = median(|| { let _s = pool().session(); for _ in 0..repeat { pool().run(tasks, &|_| {
                thread_local! { static MINE: (Aligned<f32>, Aligned<f32>) = (Aligned::of(&[1e-3f32; 48 * 512]), Aligned::of(&[1e-3f32; 512 * 32])); }
                MINE.with(|(a, b)| { let mut c = [0f32; BLOCK * 32]; for _ in 0..2 { for d in (0..512).step_by(DEPTH) { unsafe { mul_panel_f32(48, DEPTH, a.as_ptr().add(d), 512, b.as_ptr().add(d * width), c.as_mut_ptr(), width, d == 0) } } } std::hint::black_box(&c); });
            }); } });
            println!("  private data, {repeat} sections: {:.0} GFLOPS", tasks as f64 * repeat as f64 * 2.0 * 2.0 * 48.0 * 512.0 * width as f64 / best / 1e6);
        }
        let rows = 198;
        for (count, repeat) in [(1, 84), (28, 3)] {
            let layers: Vec<(Linear, Linear)> = (0..count).map(|l| (Linear::new(512, 2048, |i, o| (i * o + l) as f32 * 1e-9, None), Linear::new(2048, 512, |i, o| (i * o + l) as f32 * 1e-9, None))).collect();
            let (mut x, mut y) = (Aligned::of(&vec![0.1f32; rows * 512]), Aligned::zeroed(rows * 2048));
            for part in 0..2 {
                let (_, best) = median(|| { let _s = pool().session(); for _ in 0..repeat { for (a, b) in &layers { if part == 0 { a.apply(rows, &x, &mut y, After::Store) } else { b.apply(rows, &y, &mut x, After::Store) } } } });
                println!("  {count} layers, part {part}: {:.0} GFLOPS", 84.0 * 2.0 * 512.0 * 2048.0 * rows as f64 / best / 1e6);
            }
        }
        if std::env::var("SHORT").is_ok() { return; }
        let layers: Vec<(Linear, Linear)> = (0..28).map(|l| (Linear::new(512, 2048, |i, o| (i * o + l) as f32 * 1e-9, None), Linear::new(2048, 512, |i, o| (i * o + l) as f32 * 1e-9, None))).collect();
        let (mut x, mut y) = (Aligned::of(&vec![0.1f32; rows * 512]), Aligned::zeroed(rows * 2048));
        let (time, best) = median(|| { let _s = pool().session(); for _ in 0..3 { for (a, b) in &layers { a.apply(rows, &x, &mut y, After::Store); b.apply(rows, &y, &mut x, After::Store); } } });
        let work = 3.0 * 28.0 * 2.0 * 2.0 * 512.0 * 2048.0 * rows as f64;
        println!("{threads} threads, {:?}: f32 {time:.1} ms for 3 steps (best {best:.1}): {:.0} GFLOPS (best {:.0})", level(), work / time / 1e6, work / best / 1e6);
        drop(layers);
        let rows = 219;
        let weight = |i: usize, o: usize| ((i * 7 + o * 3) % 255) as f32 - 127.0;
        let layers: Vec<(Blocks, Blocks)> = (0..56).map(|_| (Blocks::round(1024, 4096, &weight, None), Blocks::round(4096, 1024, &weight, None))).collect();
        let (mut x, mut y) = (Aligned::of(&vec![0.1f32; rows * 1024]), Aligned::zeroed(rows * 4096));
        let (time, best) = median(|| { let _s = pool().session(); for (a, b) in &layers { a.apply(rows, &Bytes::new(rows, 1024, &x), &mut y, After::Store); b.apply(rows, &Bytes::new(rows, 4096, &y), &mut x, After::Store); } });
        let work = 56.0 * 2.0 * 1024.0 * 4096.0 * rows as f64;
        println!("  8 bit {time:.1} ms (best {best:.1}): {:.0} GMAC/s (best {:.0})", work / time / 1e6, work / best / 1e6);
    }
}
