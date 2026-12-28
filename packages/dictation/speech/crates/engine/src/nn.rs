//! Elementwise kernels, attention and the ConvNeXt block. Sequences are row-major: one row per time step.

use crate::matrix::{mul_panel_f32, tile, After, Aligned, Product};
use crate::pool::{pool, Out};
use crate::simd::{dispatch, Simd};
use std::cell::RefCell;

#[inline(always)]
unsafe fn exp<S: Simd>(x: S::F) -> S::F {
    let x = S::max(S::min(x, S::splat(88.0)), S::splat(-87.0));
    let n = S::to_int(S::mul(x, S::splat(std::f32::consts::LOG2_E)));
    let k = S::to_float(n);
    let r = S::fma(k, S::splat(-1.428_606_8e-6), S::fma(k, S::splat(-0.693_145_75), x));
    let mut y = S::splat(1.987_569_1e-4);
    for c in [1.393_199_9e-3, 8.333_345e-3, 4.166_579_6e-2, 1.666_666_6e-1, 0.5, 1.0, 1.0] { y = S::fma(y, r, S::splat(c)); }
    S::mul(y, S::exp2i(n))
}

/// The error function, after N. Juffa's erff.
#[inline(always)]
unsafe fn erf<S: Simd>(a: S::F) -> S::F {
    let (t, s) = (S::abs(a), S::mul(a, a));
    let mut near = S::splat(-5.967_617e-4);
    for c in [4.991_194_2e-3, -2.676_813_5e-2, 1.128_199_25e-1, -3.761_253_4e-1, 1.283_791_7e-1] { near = S::fma(near, s, S::splat(c)); }
    let near = S::fma(near, a, a);
    let high = S::fma(S::splat(-1.728_534_7e-5), t, S::splat(3.831_971_3e-4));
    let low = S::fma(S::splat(-3.883_964_4e-3), t, S::splat(2.425_462_2e-2));
    let mut far = S::fma(high, s, low);
    for c in [-1.067_778_8e-1, -6.348_467e-1, -1.287_175_1e-1] { far = S::fma(far, t, S::splat(c)); }
    let far = S::sub(S::splat(1.0), exp::<S>(S::fma(far, t, S::sub(S::splat(0.0), t))));
    let far = S::lt(a, S::splat(0.0), S::sub(S::splat(0.0), far), far);
    S::lt(S::splat(0.927_734_4), t, far, near)
}

/// Changes a slice vector by vector; the rest goes through a padded one. A macro, not a function that takes a closure:
/// closures do not inherit the instruction set, and each vector operation in one would be a call.
macro_rules! map {
    ($S:ident, $x:expr, $n:expr, |$v:ident| $change:expr) => {{
        let (x, n, mut i): (*mut f32, usize, usize) = ($x, $n, 0);
        while i + $S::W <= n { let $v = $S::load(x.add(i)); $S::store(x.add(i), $change); i += $S::W; }
        if i < n {
            let mut last = [0f32; 16];
            std::ptr::copy_nonoverlapping(x.add(i), last.as_mut_ptr(), n - i);
            let $v = $S::load(last.as_ptr());
            $S::store(last.as_mut_ptr(), $change);
            std::ptr::copy_nonoverlapping(last.as_ptr(), x.add(i), n - i);
        }
    }};
}

#[inline(always)]
unsafe fn gelu_v<S: Simd>(x: *mut f32, n: usize) {
    map!(S, x, n, |x| S::mul(S::mul(x, S::splat(0.5)), S::add(S::splat(1.0), erf::<S>(S::mul(x, S::splat(std::f32::consts::FRAC_1_SQRT_2))))))
}
dispatch!(fn gelu_raw(x: *mut f32, n: usize) = gelu_v);
pub fn gelu(x: &mut [f32]) { unsafe { gelu_raw(x.as_mut_ptr(), x.len()) } }

#[inline(always)]
unsafe fn silu_v<S: Simd>(x: *mut f32, n: usize) {
    map!(S, x, n, |x| S::div(x, S::add(S::splat(1.0), exp::<S>(S::sub(S::splat(0.0), x)))))
}
dispatch!(fn silu_raw(x: *mut f32, n: usize) = silu_v);
pub fn silu(x: &mut [f32]) { unsafe { silu_raw(x.as_mut_ptr(), x.len()) } }

/// One step of an LSTM, from the sums at its gates in ONNX's order: input, output, forget, cell. `cell` moves on.
#[inline(always)]
unsafe fn lstm_v<S: Simd>(gates: *const f32, n: usize, cell: *mut f32, hidden: *mut f32) {
    let (one, two) = (S::splat(1.0), S::splat(2.0));
    let mut i = 0;
    while i + S::W <= n {
        let (a, b, c, d) = (S::load(gates.add(i)), S::load(gates.add(n + i)), S::load(gates.add(2 * n + i)), S::load(gates.add(3 * n + i)));
        let zero = S::splat(0.0);
        let keep = S::div(one, S::add(one, exp::<S>(S::sub(zero, c))));
        let take = S::div(one, S::add(one, exp::<S>(S::sub(zero, a))));
        let new = S::sub(one, S::div(two, S::add(one, exp::<S>(S::mul(two, d)))));
        let now = S::fma(keep, S::load(cell.add(i)), S::mul(take, new));
        S::store(cell.add(i), now);
        let show = S::div(one, S::add(one, exp::<S>(S::sub(zero, b))));
        S::store(hidden.add(i), S::mul(show, S::sub(one, S::div(two, S::add(one, exp::<S>(S::mul(two, now)))))));
        i += S::W;
    }
}
dispatch!(fn lstm_raw(gates: *const f32, n: usize, cell: *mut f32, hidden: *mut f32) = lstm_v);
/// The width is a multiple of 16.
pub fn lstm(gates: &[f32], cell: &mut [f32], hidden: &mut [f32]) {
    let n = cell.len();
    assert!(n % 16 == 0 && gates.len() >= 4 * n && hidden.len() == n);
    unsafe { lstm_raw(gates.as_ptr(), n, cell.as_mut_ptr(), hidden.as_mut_ptr()) }
}

/// The first of the largest.
#[inline(always)]
unsafe fn largest_v<S: Simd>(x: *const f32, n: usize) -> usize {
    let (mut most, mut i) = (S::splat(f32::NEG_INFINITY), 0);
    while i + S::W <= n { most = S::max(most, S::load(x.add(i))); i += S::W; }
    let mut lanes = [f32::NEG_INFINITY; 16];
    S::store(lanes.as_mut_ptr(), most);
    let mut top = lanes.iter().fold(f32::NEG_INFINITY, |a, b| a.max(*b));
    while i < n { top = top.max(*x.add(i)); i += 1; }
    (0..n).find(|i| *x.add(*i) == top).unwrap_or(0)
}
dispatch!(fn largest_raw(x: *const f32, n: usize) -> usize = largest_v);
pub fn largest(x: &[f32]) -> usize { unsafe { largest_raw(x.as_ptr(), x.len()) } }

/// x *= sigmoid(gate)
#[inline(always)]
unsafe fn glu_v<S: Simd>(x: *mut f32, gate: *const f32, n: usize) {
    let mut i = 0;
    while i + S::W <= n {
        S::store(x.add(i), S::div(S::load(x.add(i)), S::add(S::splat(1.0), exp::<S>(S::sub(S::splat(0.0), S::load(gate.add(i)))))));
        i += S::W;
    }
    while i < n { *x.add(i) /= 1.0 + (-*gate.add(i)).exp(); i += 1; }
}
dispatch!(fn glu_raw(x: *mut f32, gate: *const f32, n: usize) = glu_v);
pub fn glu(x: &mut [f32], gate: &[f32]) { assert_eq!(x.len(), gate.len()); unsafe { glu_raw(x.as_mut_ptr(), gate.as_ptr(), x.len()) } }

#[inline(always)]
unsafe fn softmax_v<S: Simd>(x: *mut f32, n: usize) {
    let (mut top, mut i) = (f32::NEG_INFINITY, 0);
    if n >= S::W {
        let mut most = S::load(x);
        while i + S::W <= n { most = S::max(most, S::load(x.add(i))); i += S::W; }
        let mut lanes = [f32::NEG_INFINITY; 16];
        S::store(lanes.as_mut_ptr(), most);
        top = lanes.iter().fold(top, |a, b| a.max(*b));
    }
    while i < n { top = top.max(*x.add(i)); i += 1; }
    let top = S::splat(top);
    map!(S, x, n, |x| exp::<S>(S::sub(x, top)));
    let (mut sum, mut i) = (S::splat(0.0), 0);
    while i + S::W <= n { sum = S::add(sum, S::load(x.add(i))); i += S::W; }
    let mut total = S::sum(sum);
    while i < n { total += *x.add(i); i += 1; }
    let by = S::splat(1.0 / total);
    map!(S, x, n, |x| S::mul(x, by));
}
dispatch!(fn softmax_raw(x: *mut f32, n: usize) = softmax_v);
pub fn softmax(x: &mut [f32]) { unsafe { softmax_raw(x.as_mut_ptr(), x.len()) } }

#[inline(always)]
unsafe fn layer_norm_v<S: Simd>(x: *const f32, n: usize, w: *const f32, b: *const f32, eps: f32, out: *mut f32) {
    let whole = n / S::W * S::W;
    let (mut sum, mut i) = (S::splat(0.0), 0);
    while i < whole { sum = S::add(sum, S::load(x.add(i))); i += S::W; }
    let mut total = S::sum(sum);
    while i < n { total += *x.add(i); i += 1; }
    let mean = total / n as f32;
    let (m, mut sum, mut i) = (S::splat(mean), S::splat(0.0), 0);
    while i < whole { let d = S::sub(S::load(x.add(i)), m); sum = S::fma(d, d, sum); i += S::W; }
    let mut total = S::sum(sum);
    while i < n { total += (*x.add(i) - mean).powi(2); i += 1; }
    let by = 1.0 / (total / n as f32 + eps).sqrt();
    let (by_v, mut i) = (S::splat(by), 0);
    while i < whole {
        S::store(out.add(i), S::fma(S::mul(S::sub(S::load(x.add(i)), m), by_v), S::load(w.add(i)), S::load(b.add(i))));
        i += S::W;
    }
    while i < n { *out.add(i) = (*x.add(i) - mean) * by * *w.add(i) + *b.add(i); i += 1; }
}
dispatch!(fn layer_norm_raw(x: *const f32, n: usize, w: *const f32, b: *const f32, eps: f32, out: *mut f32) = layer_norm_v);

pub struct LayerNorm { pub weight: Vec<f32>, pub bias: Vec<f32>, pub epsilon: f32 }

impl LayerNorm {
    /// One row, in place.
    pub fn row(&self, x: &mut [f32]) {
        assert!(x.len() == self.weight.len() && x.len() == self.bias.len());
        unsafe { layer_norm_raw(x.as_ptr(), x.len(), self.weight.as_ptr(), self.bias.as_ptr(), self.epsilon, x.as_mut_ptr()) }
    }
}

/// out += a * w
#[inline(always)]
unsafe fn mul_add_v<S: Simd>(out: *mut f32, a: *const f32, w: *const f32, n: usize) {
    let mut i = 0;
    while i + S::W <= n { S::store(out.add(i), S::fma(S::load(a.add(i)), S::load(w.add(i)), S::load(out.add(i)))); i += S::W; }
    while i < n { *out.add(i) += *a.add(i) * *w.add(i); i += 1; }
}
dispatch!(fn mul_add_raw(out: *mut f32, a: *const f32, w: *const f32, n: usize) = mul_add_v);
pub fn mul_add(out: &mut [f32], a: &[f32], w: &[f32]) {
    assert!(a.len() == out.len() && w.len() == out.len());
    unsafe { mul_add_raw(out.as_mut_ptr(), a.as_ptr(), w.as_ptr(), out.len()) }
}

/// A convolution of each channel by itself, along time.
pub struct Depthwise { pub channels: usize, pub kernel: usize, pub dilation: usize, weight: Vec<f32>, bias: Vec<f32> }

impl Depthwise {
    /// `weight`: [channels, kernel], as ONNX has it.
    pub fn new(channels: usize, kernel: usize, dilation: usize, weight: &[f32], bias: &[f32]) -> Depthwise {
        assert!(weight.len() == channels * kernel && bias.len() == channels);
        let turned = (0..kernel * channels).map(|i| weight[i % channels * kernel + i / channels]).collect();
        Depthwise { channels, kernel, dilation, weight: turned, bias: bias.to_vec() }
    }
    /// How many rows before the first (or, half of it, on both sides) it looks at.
    pub fn reach(&self) -> usize { (self.kernel - 1) * self.dilation }
    /// One output row from the kernel's input rows, by `row(k)`.
    pub fn row<'x>(&self, row: impl Fn(usize) -> &'x [f32], out: &mut [f32]) {
        out.copy_from_slice(&self.bias);
        for k in 0..self.kernel { mul_add(out, row(k), &self.weight[k * self.channels..(k + 1) * self.channels]); }
    }
}

thread_local! { static SCRATCH: RefCell<Vec<f32>> = const { RefCell::new(Vec::new()) }; }

/// A zero-cost buffer of the thread; its contents are whatever was there.
fn scratch<T>(len: usize, use_it: impl FnOnce(&mut [f32]) -> T) -> T {
    SCRATCH.with(|cell| {
        let mut buffer = cell.borrow_mut();
        if buffer.len() < len { buffer.resize(len, 0.0); }
        use_it(&mut buffer[..len])
    })
}

/// ConvNeXt: depthwise convolution, norm, widen, GELU, narrow, scaled, onto the input.
pub struct ConvNext { pub depthwise: Depthwise, pub norm: LayerNorm, pub widen: Product, pub narrow: Product }

/// What a depthwise convolution sees beyond a sequence's ends.
#[derive(Clone, Copy)]
pub enum Edges<'a> {
    /// The kernel is centred; the first and last row repeat. Rows are sequences of this length, one after another.
    Repeat(usize),
    /// The kernel looks back only; these are the rows (as many as its reach) before the first.
    Before(&'a [f32]),
}

impl ConvNext {
    /// `x`: rows of `channels`, in place.
    pub fn apply(&self, rows: usize, x: &mut [f32], edges: Edges, work: &mut Work) {
        let channels = self.depthwise.channels;
        let hidden = self.widen.outputs();
        let Work { narrow, wide } = work;
        narrow.grow(rows * channels);
        wide.grow(rows * hidden);
        {
            let (x, reach, dilation) = (&x[..rows * channels], self.depthwise.reach(), self.depthwise.dilation);
            let out = Out::new(narrow);
            let each = 6;
            pool().run(rows.div_ceil(each), &|task| {
                for row in task * each..((task + 1) * each).min(rows) {
                    let line = unsafe { out.slice(row * channels, channels) };
                    self.depthwise.row(|k| match edges {
                        Edges::Repeat(length) => {
                            let start = row / length * length;
                            let at = (row - start + k * dilation).saturating_sub(reach / 2).min(length - 1);
                            &x[(start + at) * channels..][..channels]
                        }
                        Edges::Before(rows) => match (row + k * dilation).checked_sub(reach) {
                            Some(at) => &x[at * channels..][..channels],
                            None => &rows[(row + k * dilation) * channels..][..channels],
                        },
                    }, line);
                    self.norm.row(line);
                }
            });
        }
        self.widen.apply(rows, &narrow[..rows * channels], &mut wide[..rows * hidden], After::Map(&gelu));
        self.narrow.apply(rows, &wide[..rows * hidden], &mut x[..rows * channels], After::Onto(1.0));
    }
}

/// Buffers a stack of blocks shares.
#[derive(Default)]
pub struct Work { narrow: Aligned<f32>, wide: Aligned<f32> }

/// A matrix stored for products from the left, made at run time: keys (turned) and values of attention.
pub struct Packed { panels: Aligned<f32>, depth: usize, columns: usize }

impl Packed {
    pub fn new(depth: usize, columns: usize) -> Packed {
        Packed { panels: Aligned::any(columns.div_ceil(tile().1) * tile().1 * depth), depth, columns }
    }
    /// Fills panel `p` from rows of `stride`: a row is a column of this (`turned`) or a depth.
    fn fill(&self, panel: &mut [f32], p: usize, from: &[f32], stride: usize, turned: bool) {
        let width = tile().1;
        let columns = p * width..((p + 1) * width).min(self.columns);
        if columns.len() < width { panel.fill(0.0); }
        if turned {
            for (o, c) in columns.enumerate() {
                for (line, x) in panel.chunks_exact_mut(width).zip(&from[c * stride..][..self.depth]) { line[o] = *x; }
            }
        } else {
            for (d, line) in panel.chunks_exact_mut(width).enumerate() { line[..columns.len()].copy_from_slice(&from[d * stride..][columns.clone()]); }
        }
    }

    /// One for each head of rows of `heads` parts side by side.
    pub fn heads(rows: usize, heads: usize, from: &[f32], turned: bool) -> Vec<Packed> {
        let across = from.len() / rows;
        let width = across / heads;
        let mut all: Vec<Packed> = (0..heads).map(|_| if turned { Packed::new(width, rows) } else { Packed::new(rows, width) }).collect();
        let (panels, size) = (all[0].columns.div_ceil(tile().1), all[0].depth * tile().1);
        let outs: Vec<Out<f32>> = all.iter_mut().map(|p| Out::new(&mut p.panels)).collect();
        pool().run(heads * panels, &|task| {
            let (h, p) = (task / panels, task % panels);
            all[h].fill(unsafe { outs[h].slice(p * size, size) }, p, &from[h * width..], across, turned);
        });
        all
    }
    /// out[rows][columns] = a[rows][depth] * this. `out` has rows of `stride` >= the columns rounded up to panels.
    pub fn from_left(&self, rows: usize, a: &[f32], a_stride: usize, out: &mut [f32], stride: usize) {
        let width = tile().1;
        assert!(a.len() >= (rows - 1) * a_stride + self.depth && stride >= self.padded() && out.len() >= rows * stride);
        for p in 0..self.columns.div_ceil(width) {
            unsafe { mul_panel_f32(rows, self.depth, a.as_ptr(), a_stride, self.panels.as_ptr().add(p * width * self.depth), out.as_mut_ptr().add(p * width), stride, true) }
        }
    }
    /// As `from_left`, for the panels that hold these columns only; returns the first column of `out`.
    pub fn columns_from_left(&self, rows: usize, a: &[f32], a_stride: usize, columns: std::ops::Range<usize>, out: &mut [f32], stride: usize) -> usize {
        let width = tile().1;
        let panels = columns.start / width..columns.end.div_ceil(width);
        assert!(a.len() >= (rows - 1) * a_stride + self.depth && stride >= panels.len() * width && out.len() >= rows * stride && columns.end <= self.columns);
        for (i, p) in panels.clone().enumerate() {
            unsafe { mul_panel_f32(rows, self.depth, a.as_ptr(), a_stride, self.panels.as_ptr().add(p * width * self.depth), out.as_mut_ptr().add(i * width), stride, true) }
        }
        panels.start * width
    }
    pub fn padded(&self) -> usize { self.columns.next_multiple_of(tile().1) }
}

/// Keys and values of one attention, per head.
pub struct Memory { heads: Vec<(Packed, Packed)>, pub length: usize, width: usize }

impl Memory {
    /// From rows of keys and values, `heads` side by side in each.
    pub fn new(length: usize, heads: usize, keys: &[f32], values: &[f32]) -> Memory {
        let width = keys.len() / length / heads;
        let all = Packed::heads(length, heads, keys, true).into_iter().zip(Packed::heads(length, heads, values, false)).collect();
        Memory { heads: all, length, width }
    }

    /// `attend` with scores of distances added: other queries, and per head the keys of the distances from length - 1
    /// down to 1 - length.
    pub fn attend_near(&self, rows: usize, queries: &[f32], scale: f32, near: Option<(&[f32], &[Packed])>,
                       extra: &(dyn Fn(usize, usize, &[f32], &mut [f32]) + Sync), out: &mut [f32]) {
        self.run(rows, queries, scale, &no_bias, near, extra, out)
    }

    /// `out` = softmax((queries keys^T + `bias(head, row, scores)`) * scale) values, heads side by side. `extra` sees each
    /// row's weights and may add to its output.
    pub fn attend(&self, rows: usize, queries: &[f32], scale: f32, bias: &(dyn Fn(usize, usize, &mut [f32]) + Sync),
                  extra: &(dyn Fn(usize, usize, &[f32], &mut [f32]) + Sync), out: &mut [f32]) {
        self.run(rows, queries, scale, bias, None, extra, out)
    }

    #[allow(clippy::too_many_arguments)]
    fn run(&self, rows: usize, queries: &[f32], scale: f32, bias: &(dyn Fn(usize, usize, &mut [f32]) + Sync), near: Option<(&[f32], &[Packed])>,
           extra: &(dyn Fn(usize, usize, &[f32], &mut [f32]) + Sync), out: &mut [f32]) {
        let (heads, width) = (self.heads.len(), self.width);
        let across = heads * width;
        assert!(queries.len() >= rows * across && out.len() >= rows * across);
        let each = 24;
        let blocks = rows.div_ceil(each);
        let target = Out::new(out);
        pool().run(blocks * heads, &|task| {
            let (h, first) = (task / blocks, task % blocks * each);
            let rows = each.min(rows - first);
            let (keys, values) = &self.heads[h];
            let (wide, narrow) = (keys.padded(), values.padded());
            let far = if near.is_some() { (self.length + each).next_multiple_of(tile().1) + 2 * tile().1 } else { 0 };
            scratch(rows * (wide + narrow + far), |buffer| {
                let (scores, rest) = buffer.split_at_mut(rows * wide);
                let (result, distances) = rest.split_at_mut(rows * narrow);
                keys.from_left(rows, &queries[first * across + h * width..], across, scores, wide);
                if let Some((queries, places)) = near {
                    // Row r looks at distances r down to r - (length - 1): columns length - 1 - r and on.
                    let columns = self.length - (first + rows)..2 * self.length - 1 - first;
                    let start = places[h].columns_from_left(rows, &queries[first * across + h * width..], across, columns, distances, far);
                    for r in 0..rows {
                        let from = &distances[r * far + self.length - 1 - (first + r) - start..][..self.length];
                        scores[r * wide..][..self.length].iter_mut().zip(from).for_each(|(s, d)| *s += d);
                    }
                }
                for r in 0..rows {
                    let line = &mut scores[r * wide..r * wide + self.length];
                    bias(h, first + r, line);
                    if scale != 1.0 { line.iter_mut().for_each(|x| *x *= scale); }
                    softmax(line);
                }
                values.from_left(rows, scores, wide, result, narrow);
                for r in 0..rows {
                    let line = &mut result[r * narrow..r * narrow + width];
                    extra(h, first + r, &scores[r * wide..r * wide + self.length], line);
                    unsafe { target.slice((first + r) * across + h * width, width) }.copy_from_slice(line);
                }
            });
        });
    }
}

pub fn no_bias(_: usize, _: usize, _: &mut [f32]) {}
pub fn no_extra(_: usize, _: usize, _: &[f32], _: &mut [f32]) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn functions_are_accurate() {
        let points: Vec<f32> = (-40000..40000).map(|i| i as f32 * 3e-4).collect();
        let erf = |x: f64| { // series and continued product are overkill here: numerical integration
            let n = 2000; let h = x / n as f64;
            let f = |t: f64| (-t * t).exp();
            (0..n).map(|i| { let a = i as f64 * h; (f(a) + 4.0 * f(a + h / 2.0) + f(a + h)) * h / 6.0 }).sum::<f64>() * 2.0 / std::f64::consts::PI.sqrt()
        };
        let (mut g, mut s) = (points.clone(), points.clone());
        gelu(&mut g);
        silu(&mut s);
        for (i, x) in points.iter().enumerate().step_by(37) {
            let x = *x as f64;
            assert!((g[i] as f64 - 0.5 * x * (1.0 + erf(x / 2f64.sqrt()))).abs() < 1e-6 * (1.0 + x.abs()), "gelu {x}: {}", g[i]);
            assert!((s[i] as f64 - x / (1.0 + (-x).exp())).abs() < 4e-7 * (1.0 + x.abs()), "silu {x}");
        }
        let mut p = [1.0f32, 2.0, 3.0, -50.0, 0.5, 1.5, 2.5, 3.5, 0.0];
        let want: Vec<f64> = { let e: Vec<f64> = p.iter().map(|x| (*x as f64).exp()).collect(); let t: f64 = e.iter().sum(); e.iter().map(|x| x / t).collect() };
        softmax(&mut p);
        for (a, b) in p.iter().zip(want) { assert!((*a as f64 - b).abs() < 1e-6); }
    }
}
