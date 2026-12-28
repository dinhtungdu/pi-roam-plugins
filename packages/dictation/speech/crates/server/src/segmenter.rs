//! Speech segmentation: the voice activity detector plus a pre-roll, so quiet first words survive.
//!
//! The detector starts an utterance 2 windows + min speech before the window in which it is sure of speech, so a first
//! word too quiet or short to make it sure is lost. The segmenter keeps recent audio and starts the utterance `preroll`
//! before that window, never reaching back into the previous utterance.
//!
//! If a client stops sending mid-utterance, the server calls `flush` once `stalled`, so the utterance still ends on time.
//!
//! **Looking ahead.** An utterance ends a whole pause (0.8 s, and `linger`) after the last word, and what it holds is known long
//! before: the detector cuts it at a point fixed by where the silence began. After `PAUSE` windows of silence,
//! `Event::Pause` carries the utterance as it will be if nobody speaks on. The server decodes it at once and uses the
//! text only if the utterance's samples turn out equal.
//!
//! The end-of-speech pause changes per connection with `set_silence`, at the next point outside an utterance, with a new
//! detector; sample indices go on through `base`.

use crate::vad::{samples, Detector, WINDOW};

pub use crate::vad::RATE;
pub const MIN_SILENCE: f32 = 0.3;
pub const MAX_SILENCE: f32 = 2.0;
const STALL_MARGIN: f32 = 0.3;
/// Windows of silence before `Event::Pause`: 0.192 s, below `MIN_SILENCE`.
const PAUSE: usize = 6;

#[derive(Debug, PartialEq)]
pub enum Event {
    Start,
    /// A pause began: the utterance, should it end here.
    Pause(Vec<f32>),
    /// The speaker went on after a pause.
    Resume,
    End(Vec<f32>),
}

#[derive(Clone)]
pub struct Settings {
    pub threshold: f32,
    pub silence: f32,
    pub min_speech: f32,
    pub preroll_ms: f32,
    /// Added to `silence`. Silero 4, which this service had first, went on hearing speech for some tenths of a second
    /// after it; Silero 6 stops with the voice. In meetings people who pause to think are cut off as often as before
    /// with this much (at 0.8 s), and half as often again without it.
    pub linger: f32,
}

impl Default for Settings {
    fn default() -> Self {
        Settings { threshold: 0.5, silence: 0.8, min_speech: 0.15, preroll_ms: 750.0, linger: 0.25 }
    }
}

impl Settings {
    fn detector(&self) -> Detector {
        Detector::new(self.threshold, self.silence + self.linger, self.min_speech)
    }
}

/// The recent audio when speech was detected.
struct Snapshot {
    detected: usize,
    start: usize,
    audio: Vec<f32>,
}

/// The utterance in progress.
struct Current {
    /// Index of `audio`'s first sample.
    begin: usize,
    audio: Vec<f32>,
    /// Where the finished utterance will start.
    cut: usize,
}

pub struct Segmenter {
    settings: Settings,
    preroll: usize,
    vad: Detector,
    /// `Pause` was said, and nobody has spoken since.
    paused: bool,
    /// History kept: the pre-roll and the detector's own look-back.
    keep: usize,
    next_silence: Option<f32>,
    /// Utterances started so far, never reset: tells a stale interim from a current one.
    pub utterances: u64,
    /// Index of the detector's sample 0.
    base: usize,
    pending: Vec<f32>,
    history: Vec<f32>,
    history_start: usize,
    /// Samples given to the detector since the last reset.
    fed: usize,
    pub speaking: bool,
    snapshot: Option<Snapshot>,
    previous_end: usize,
    current: Option<Current>,
    /// Samples fed since speech was detected.
    pub since_start: usize,
}

impl Segmenter {
    pub fn new(settings: Settings) -> Self {
        let preroll = (RATE as f32 * settings.preroll_ms.max(0.0) / 1000.0) as usize;
        Segmenter {
            vad: settings.detector(),
            paused: false,
            keep: preroll + RATE,
            preroll,
            settings,
            next_silence: None,
            utterances: 0,
            base: 0,
            pending: vec![],
            history: vec![],
            history_start: 0,
            fed: 0,
            speaking: false,
            snapshot: None,
            previous_end: 0,
            current: None,
            since_start: 0,
        }
    }

    /// Takes these probabilities of speech, window by window, instead of the detector's own.
    #[cfg(test)]
    pub fn follow(&mut self, probabilities: impl DoubleEndedIterator<Item = f32>) {
        self.vad.script = probabilities.rev().collect();
    }

    pub fn silence(&self) -> f32 {
        self.settings.silence
    }

    /// The pause that ends an utterance, `MIN_SILENCE` to `MAX_SILENCE` (checked by the caller), from the next one on.
    pub fn set_silence(&mut self, seconds: f32) {
        self.next_silence = Some(seconds);
    }

    /// What `silence` will be: the pending change, or the current value.
    pub fn next_silence(&self) -> f32 {
        self.next_silence.unwrap_or(self.settings.silence)
    }

    pub fn reset(&mut self) {
        self.vad.reset();
        self.paused = false;
        self.base = 0;
        self.pending.clear();
        self.history.clear();
        self.history_start = 0;
        self.fed = 0;
        self.speaking = false;
        self.snapshot = None;
        self.previous_end = 0;
        self.current = None;
        self.since_start = 0;
    }

    /// The utterance so far, from as early as it may start; `None` outside one.
    pub fn partial(&self) -> Option<&[f32]> {
        self.current.as_ref().map(|current| &current.audio[..])
    }

    /// Mid-utterance, and no audio for longer than the pause.
    pub fn stalled(&self, idle: f32) -> bool {
        self.speaking && idle > self.settings.silence + STALL_MARGIN
    }

    /// Ends the utterance as if silence had arrived, for clients that stop sending in the middle of one.
    pub fn flush(&mut self) -> Vec<Event> {
        let mut events = vec![];
        let step = vec![0.0; RATE / 10];
        // Silero's probability decays over a few windows, then the pause must pass: at most the pause + 1 s.
        for _ in 0..((self.settings.silence + self.settings.linger + 1.0) * 10.0) as usize {
            events.extend(self.accept(&step));
            if !self.speaking {
                break;
            }
        }
        events
    }

    /// Feeds 16 kHz audio of any length.
    pub fn accept(&mut self, samples: &[f32]) -> Vec<Event> {
        let mut events = vec![];
        self.pending.extend_from_slice(samples);
        let pending = std::mem::take(&mut self.pending);
        let mut windows = pending.chunks_exact(WINDOW);
        for window in &mut windows {
            self.window(window, &mut events);
        }
        self.pending = windows.remainder().to_vec();
        events
    }

    fn window(&mut self, window: &[f32], events: &mut Vec<Event>) {
        if !self.speaking {
            self.apply_silence();
        }
        let ended = self.vad.accept(window);
        self.fed += WINDOW;
        self.history.extend_from_slice(window);
        if self.history.len() > self.keep {
            let drop = self.history.len() - self.keep;
            self.history.drain(..drop);
            self.history_start += drop;
        }
        if let (true, Some(current)) = (self.speaking, &mut self.current) {
            current.audio.extend_from_slice(window);
            self.since_start += WINDOW;
        }
        if let (Some(start), false) = (self.vad.speaking(), self.speaking) {
            self.start(self.base + start);
            events.push(Event::Start);
        }
        if let Some((start, audio)) = ended {
            let start = self.base + start;
            self.speaking = false;
            self.paused = false;
            self.current = None;
            let end = start + audio.len();
            events.push(Event::End(self.extend(start, audio)));
            self.previous_end = end;
        }
        match self.vad.pause() {
            Some((silent, end)) if silent >= PAUSE * WINDOW && !self.paused => {
                self.paused = true;
                events.extend(self.ahead(self.base + end).map(Event::Pause));
            }
            None if self.paused => {
                self.paused = false;
                events.push(Event::Resume);
            }
            _ => {}
        }
    }

    fn apply_silence(&mut self) {
        if let Some(silence) = self.next_silence.take() {
            self.settings.silence = silence;
            self.vad = self.settings.detector();
            self.base = self.fed;
        }
    }

    /// Speech was detected; the detector has the utterance start at `start`.
    fn start(&mut self, start: usize) {
        self.speaking = true;
        self.utterances += 1;
        self.since_start = 0;
        let floor = self.history_start.max(self.previous_end);
        // For the interims: earlier than the finished utterance by as much as the detector looks back.
        let look_back = 2 * WINDOW + samples(self.settings.min_speech);
        let begin = self.fed.saturating_sub(self.preroll + look_back).max(floor);
        // Where `extend` will have it start.
        let cut = if self.preroll == 0 { start } else { self.fed.saturating_sub(self.preroll).max(floor).min(start) };
        self.current = Some(Current { begin, audio: self.history[begin - self.history_start..].to_vec(), cut });
        self.snapshot = Some(Snapshot { detected: self.fed, start: self.history_start, audio: self.history.clone() });
    }

    /// The utterance if it ends at `end`.
    fn ahead(&self, end: usize) -> Option<Vec<f32>> {
        let current = self.current.as_ref()?;
        current.audio.get(current.cut.checked_sub(current.begin)?..end.checked_sub(current.begin)?).map(<[f32]>::to_vec)
    }

    fn extend(&mut self, start: usize, audio: Vec<f32>) -> Vec<f32> {
        let Some(snapshot) = self.snapshot.take() else { return audio };
        if self.preroll == 0 || start < snapshot.start || start > snapshot.start + snapshot.audio.len() {
            return audio; // no pre-roll, or a continuation after a long utterance was split
        }
        let begin = snapshot.detected.saturating_sub(self.preroll).max(snapshot.start).max(self.previous_end);
        if begin >= start {
            return audio;
        }
        let mut out = snapshot.audio[begin - snapshot.start..start - snapshot.start].to_vec();
        out.extend(audio);
        out
    }
}
