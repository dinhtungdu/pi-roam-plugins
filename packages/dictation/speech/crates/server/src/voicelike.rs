//! Eight seconds that the voice activity detector takes for speech: pulses through the resonances of four vowels, at the
//! pace of syllables, with pauses, a quiet word and a noise. Made here rather than recorded, so no recording is kept.
//! Only sums and products of written numbers, which every processor rounds alike: the same samples everywhere.

const VOWELS: [[(f64, f64); 3]; 4] = [
    [(1.895914, -0.976713), (1.787689, -0.965274), (1.123231, -0.953969)], // a
    [(1.965476, -0.976713), (1.22255, -0.965274), (0.740451, -0.953969)],  // i
    [(1.927266, -0.976713), (1.859027, -0.965274), (1.141981, -0.953969)], // o
    [(1.93392, -0.976713), (1.473944, -0.965274), (1.097989, -0.953969)],  // e
];

struct Noise(u64);

impl Noise {
    /// -1 to 1.
    fn next(&mut self) -> f64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 >> 40) as f64 / 8_388_608.0 - 1.0
    }
}

/// `syllables` of 0.2 s, `loud` at their peak.
fn word(syllables: usize, first: usize, loud: f64, noise: &mut Noise, out: &mut Vec<f64>) {
    const SYLLABLE: usize = 3200;
    let mut state = [[0.0f64; 2]; 3];
    let mut next_pulse = 0;
    for n in 0..syllables * SYLLABLE {
        let (syllable, at) = (n / SYLLABLE, n % SYLLABLE);
        let mut x = noise.next() * 0.02;
        if n == next_pulse {
            x += 1.0;
            // The pitch falls over the word and wavers with each syllable.
            next_pulse += 118 + 14 * n / (syllables * SYLLABLE) + at / 400;
        }
        for (resonance, (a, b)) in state.iter_mut().zip(VOWELS[(first + syllable * 3) % 4]) {
            let y = x * 0.35 + a * resonance[0] + b * resonance[1];
            *resonance = [y, resonance[0]];
            x = y;
        }
        // Up in 40 ms, down in 60, never quite silent between syllables.
        let envelope = (at as f64 / 640.0).min((SYLLABLE - at) as f64 / 960.0).min(1.0).max(0.08);
        out.push(x * envelope * loud);
    }
}

/// The scene as 16-bit samples at 16 kHz.
pub fn scene() -> Vec<i16> {
    let mut noise = Noise(0x9E37_79B9_7F4A_7C15);
    let mut out = vec![0.0; 8000];
    let pause = |out: &mut Vec<f64>, samples: usize| out.resize(out.len() + samples, 0.0);
    word(2, 0, 0.002, &mut noise, &mut out); // a quiet word just before
    pause(&mut out, 1500);
    word(7, 1, 0.08, &mut noise, &mut out);
    pause(&mut out, 9600); // shorter than the usual pause, longer than the shortest
    word(6, 2, 0.08, &mut noise, &mut out);
    pause(&mut out, 18_000);
    (0..9000).for_each(|_| out.push(noise.next() * 0.02));
    pause(&mut out, 4000);
    word(4, 3, 0.05, &mut noise, &mut out);
    pause(&mut out, 28_000);
    out.iter().map(|sample| ((sample + noise.next() * 0.001).clamp(-1.0, 1.0) * 32767.0) as i16).collect()
}
