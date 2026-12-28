//! Log-mel features as NVIDIA's NeMo computes them for Parakeet: pre-emphasis, a Hann window of 25 ms every 10 ms,
//! Slaney's mel filters up to 8 kHz, the logarithm, each filter normalised over the utterance.

use crate::pool::{pool, Out};

pub const MELS: usize = 128;
const WINDOW: usize = 400;
pub const SHIFT: usize = 160;
const FFT: usize = 512;
/// Added before the logarithm, so silence has one.
const FLOOR: f32 = 1.0 / (1 << 24) as f32;

pub struct Features { window: Vec<f32>, filters: Vec<(usize, Vec<f32>)>, twiddles: Vec<(f32, f32)>, turns: Vec<(f32, f32)> }

impl Features {
    pub fn new() -> Features {
        // Linear up to 1 kHz (mel 15), then 27 steps for each factor of 6.4.
        let mel = |hz: f64| if hz <= 1000.0 { hz * 3.0 / 200.0 } else { 15.0 + 27.0 * (hz / 1000.0).ln() / 6.4f64.ln() };
        let hz = |mel: f64| if mel <= 15.0 { 200.0 / 3.0 * mel } else { 1000.0 * ((mel - 15.0) * 6.4f64.ln() / 27.0).exp() };
        let step = mel(8000.0) / (MELS + 1) as f64;
        let filters = (0..MELS).map(|m| {
            let (left, middle, right) = (hz(m as f64 * step), hz((m + 1) as f64 * step), hz((m + 2) as f64 * step));
            let bins: Vec<(usize, f32)> = (0..=FFT / 2).map(|i| (i, 31.25 * i as f64)).filter(|(_, f)| *f > left && *f < right)
                .map(|(i, f)| (i, (((f - left) / (middle - left)).min((right - f) / (right - middle)) * 2.0 / (right - left)) as f32)).collect();
            (bins.first().map_or(0, |b| b.0), bins.iter().map(|b| b.1).collect())
        }).collect();
        let angle = |i: usize, n: usize| { let (sin, cos) = (-std::f64::consts::TAU * i as f64 / n as f64).sin_cos(); (cos as f32, sin as f32) };
        Features {
            window: (0..WINDOW).map(|i| (0.5 - 0.5 * (std::f64::consts::TAU * i as f64 / (WINDOW - 1) as f64).cos()) as f32).collect(),
            filters,
            twiddles: (0..FFT / 4).map(|i| angle(i, FFT / 2)).collect(),
            turns: (0..=FFT / 4).map(|i| angle(i, FFT)).collect(),
        }
    }

    /// |spectrum|^2 of FFT real samples: a complex transform of half the size, then taken apart.
    fn power(&self, x: &[f32; FFT], out: &mut [f32; FFT / 2 + 1]) {
        const N: usize = FFT / 2;
        let mut z = [(0f32, 0f32); N];
        for (i, z) in z.iter_mut().enumerate() {
            let from = i.reverse_bits() >> (usize::BITS - N.trailing_zeros());
            *z = (x[2 * from], x[2 * from + 1]);
        }
        let mut size = 2;
        while size <= N {
            let skip = N / size;
            for block in z.chunks_exact_mut(size) {
                let (low, high) = block.split_at_mut(size / 2);
                for (k, (a, b)) in low.iter_mut().zip(high).enumerate() {
                    let t = self.twiddles[k * skip];
                    let turned = (b.0 * t.0 - b.1 * t.1, b.0 * t.1 + b.1 * t.0);
                    *b = (a.0 - turned.0, a.1 - turned.1);
                    *a = (a.0 + turned.0, a.1 + turned.1);
                }
            }
            size *= 2;
        }
        for k in 0..=N / 2 {
            let (a, b) = (z[k], z[(N - k) % N]);
            let (even, odd) = (((a.0 + b.0) * 0.5, (a.1 - b.1) * 0.5), ((a.1 + b.1) * 0.5, (b.0 - a.0) * 0.5));
            let t = self.turns[k];
            let turned = (odd.0 * t.0 - odd.1 * t.1, odd.0 * t.1 + odd.1 * t.0);
            out[k] = (even.0 + turned.0).powi(2) + (even.1 + turned.1).powi(2);
            out[N - k] = (even.0 - turned.0).powi(2) + (turned.1 - even.1).powi(2);
        }
    }

    /// Rows of MELS, one per whole 10 ms. The window is centred on each step; beyond the ends is silence.
    pub fn compute(&self, samples: &[f32]) -> Vec<f32> {
        let frames = samples.len() / SHIFT;
        let mut out = vec![0f32; frames * MELS];
        let target = Out::new(&mut out);
        pool().run(frames.div_ceil(16), &|task| {
            for frame in task * 16..((task + 1) * 16).min(frames) {
                let mut x = [0f32; FFT];
                for (i, w) in self.window.iter().enumerate() {
                    let Some(at) = (frame * SHIFT + i).checked_sub(WINDOW / 2).filter(|at| *at < samples.len()) else { continue };
                    x[(FFT - WINDOW) / 2 + i] = (samples[at] - if at > 0 { 0.97 * samples[at - 1] } else { 0.0 }) * w;
                }
                let mut power = [0f32; FFT / 2 + 1];
                self.power(&x, &mut power);
                let row = unsafe { target.slice(frame * MELS, MELS) };
                for (y, (first, weights)) in row.iter_mut().zip(&self.filters) {
                    *y = (power[*first..].iter().zip(weights).map(|(p, w)| p * w).sum::<f32>() + FLOOR).ln();
                }
            }
        });
        for m in 0..MELS {
            let column = || out.iter().skip(m).step_by(MELS);
            let mean = column().map(|x| *x as f64).sum::<f64>() / frames as f64;
            let spread = (column().map(|x| (*x as f64 - mean).powi(2)).sum::<f64>() / (frames.max(2) - 1) as f64).sqrt();
            let by = 1.0 / (spread + 1e-5);
            out.iter_mut().skip(m).step_by(MELS).for_each(|x| *x = ((*x as f64 - mean) * by) as f32);
        }
        out
    }
}
