//! Supertonic 3: text to 44.1 kHz speech. A duration predictor and a text encoder, five steps of a flow over the
//! sentence's latent, and a vocoder.
//!
//! At full precision the arithmetic is the published ONNX graphs'; by default the wide layers round to 8 bits where the
//! processor is fast at that (`rounds`). Both have two shortcuts that change nothing: what the five steps have in
//! common (keys and values of text and style) is made once, and attention to the "no text" of the unconditional half,
//! whose values are all the same, is that value. The vocoder only looks back, so it renders the latent piece by piece.

use crate::matrix::{After, Aligned, Linear, Product};
use crate::simd::fast_bytes;
use crate::nn::{no_bias, no_extra, ConvNext, Depthwise, Edges, LayerNorm, Memory, Work};
use crate::onnx::{with_file, Model};
use crate::pool::{pool, Out};
use crate::text;
use crate::{Sentence, Sink, Tts, LANGUAGES, SAMPLE_RATE, VOICES};
use anyhow::{ensure, Context, Result};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::Mutex;

const STEPS: usize = 5;
const LATENT: usize = 144; // of a latent frame: 6 vocoder frames of 24
const PER_FRAME: usize = 6;
const HOP: usize = 512; // samples of a vocoder frame
/// Latent frames (70 ms each) in the first chunk; the rest follows in one.
const FIRST: usize = 12;
/// Chunks end where a sample of 48 kHz playback does, so that resampling each apart leaves no seam.
const SEAM: usize = 147;

/// A convolution of width 1.
fn conv1(model: &Model, name: &str, bias: bool) -> Result<Linear> {
    let weight = model.tensor(&format!("{name}.weight"))?;
    let (outputs, inputs) = (weight.shape[0], weight.shape[1..].iter().product::<usize>());
    let weight = weight.floats()?;
    let bias = if bias { Some(model.floats(&format!("{name}.bias"))?) } else { None };
    Ok(Linear::new(inputs, outputs, |i, o| weight[o * inputs + i], bias.as_deref()))
}

/// Whether the wide layers (512 to 2048 and back, nearly all of the work) compute in 8 bits: the same words and timing,
/// a sound that could not be told apart by ear, about twice as fast. PI_SPEECH_VOICE_PRECISION: `8bit`, `full`, or by
/// what the processor does faster.
fn rounds() -> bool {
    match std::env::var("PI_SPEECH_VOICE_PRECISION").as_deref() {
        Ok("8bit") => true,
        Ok("full") => false,
        _ => fast_bytes(),
    }
}

/// A wide layer: a convolution of width 1 with a bias, `scale` times each output.
fn wide(model: &Model, name: &str, scale: Option<&[f32]>) -> Result<Product> {
    let weight = model.tensor(&format!("{name}.weight"))?;
    let (outputs, inputs) = (weight.shape[0], weight.shape[1]);
    let (weight, mut bias) = (weight.floats()?, model.floats(&format!("{name}.bias"))?);
    if let Some(scale) = scale { bias.iter_mut().zip(scale).for_each(|(b, s)| *b *= s); }
    let by = |o: usize| scale.map_or(1.0, |s| s[o]);
    Ok(Product::new(rounds() && inputs * outputs >= 1 << 20, inputs, outputs, |i, o| weight[o * inputs + i] * by(o), Some(&bias)))
}

/// A product whose weights have no name of their own: found by the node that reads them.
fn product(model: &Model, node: &str, bias: &str) -> Result<Linear> {
    let weight = model.read_by(node, 1)?;
    let (inputs, outputs) = (weight.shape[0], weight.shape[1]);
    let weight = weight.floats()?;
    Ok(Linear::new(inputs, outputs, |i, o| weight[i * outputs + o], Some(&model.floats(bias)?)))
}

fn norm(model: &Model, name: &str) -> Result<LayerNorm> {
    Ok(LayerNorm { weight: model.floats(&format!("{name}.weight"))?, bias: model.floats(&format!("{name}.bias"))?, epsilon: 1e-6 })
}

fn convnext(model: &Model, name: &str, dilation: usize) -> Result<ConvNext> {
    let nested = if model.tensor(&format!("{name}.dwconv.net.weight")).is_ok() { ".net" } else { "" };
    let weight = model.tensor(&format!("{name}.dwconv{nested}.weight"))?;
    let scale = model.floats(&format!("{name}.gamma"))?;
    Ok(ConvNext {
        depthwise: Depthwise::new(weight.shape[0], weight.shape[2], dilation, &weight.floats()?, &model.floats(&format!("{name}.dwconv{nested}.bias"))?),
        norm: norm(model, &format!("{name}.norm.norm"))?,
        widen: wide(model, &format!("{name}.pwconv1"), None)?,
        narrow: wide(model, &format!("{name}.pwconv2"), Some(&scale))?,
    })
}

fn apply(linear: &Linear, rows: usize, x: &[f32]) -> Aligned<f32> {
    let mut y = Aligned::any(rows * linear.outputs);
    linear.apply(rows, x, &mut y, After::Store);
    y
}

fn norm_rows(norm: &LayerNorm, x: &mut [f32]) {
    let width = norm.weight.len();
    let (rows, out) = (x.len() / width, Out::new(x));
    pool().run(rows.div_ceil(16), &|task| {
        for row in task * 16..((task + 1) * 16).min(rows) { norm.row(unsafe { out.slice(row * width, width) }); }
    });
}

fn add(x: &mut [f32], y: &[f32]) { x.iter_mut().zip(y).for_each(|(x, y)| *x += y); }

/// A character encoder: ConvNeXt blocks, then self-attention that knows distances up to 4, as in VITS.
struct Characters { embedding: Vec<f32>, width: usize, blocks: Vec<ConvNext>, layers: Vec<Layer> }
struct Layer { query: Linear, key: Linear, value: Linear, out: Linear, near_keys: Vec<f32>, near_values: Vec<f32>, norms: [LayerNorm; 2], widen: Linear, narrow: Linear }
const NEAR: usize = 4;

impl Characters {
    fn load(model: &Model, name: &str, dilations: &[usize], layers: usize) -> Result<Characters> {
        let embedding = model.tensor(&format!("{name}.text_embedder.char_embedder.weight"))?;
        Ok(Characters {
            width: embedding.shape[1],
            embedding: embedding.floats()?,
            blocks: dilations.iter().enumerate().map(|(i, d)| convnext(model, &format!("{name}.convnext.convnext.{i}"), *d)).collect::<Result<_>>()?,
            layers: (0..layers).map(|i| {
                let base = format!("{name}.attn_encoder");
                let part = |part: &str| conv1(model, &format!("{base}.attn_layers.{i}.{part}"), true);
                Ok(Layer {
                    query: part("conv_q")?, key: part("conv_k")?, value: part("conv_v")?, out: part("conv_o")?,
                    near_keys: model.floats(&format!("{base}.attn_layers.{i}.emb_rel_k"))?,
                    near_values: model.floats(&format!("{base}.attn_layers.{i}.emb_rel_v"))?,
                    norms: [norm(model, &format!("{base}.norm_layers_1.{i}.norm"))?, norm(model, &format!("{base}.norm_layers_2.{i}.norm"))?],
                    widen: conv1(model, &format!("{base}.ffn_layers.{i}.conv_1"), true)?,
                    narrow: conv1(model, &format!("{base}.ffn_layers.{i}.conv_2"), true)?,
                })
            }).collect::<Result<_>>()?,
        })
    }

    /// Rows for `first` (if any) and each character.
    fn encode(&self, first: Option<&[f32]>, ids: &[usize]) -> Aligned<f32> {
        let mut x: Vec<f32> = first.unwrap_or(&[]).to_vec();
        for id in ids { x.extend_from_slice(&self.embedding[id * self.width..(id + 1) * self.width]); }
        let (rows, mut x) = (x.len() / self.width, Aligned::of(&x));
        let mut work = Work::default();
        for block in &self.blocks { block.apply(rows, &mut x, Edges::Repeat(rows), &mut work); }
        let before = x.to_vec();
        for layer in &self.layers { layer.apply(rows, &mut x); }
        add(&mut x, &before);
        x
    }
}

impl Layer {
    fn apply(&self, rows: usize, x: &mut [f32]) {
        let across = self.query.outputs;
        let width = self.near_keys.len() / (2 * NEAR + 1);
        let scale = 1.0 / (width as f32).sqrt();
        let queries = apply(&self.query, rows, x);
        let memory = Memory::new(rows, across / width, &apply(&self.key, rows, x), &apply(&self.value, rows, x));
        let near = |row: usize| row.saturating_sub(NEAR)..(row + NEAR + 1).min(rows);
        let mut seen = Aligned::any(rows * across);
        memory.attend(rows, &queries, scale, &|head, row, scores| {
            let query = &queries[row * across + head * width..][..width];
            for at in near(row) {
                let key = &self.near_keys[(at + NEAR - row) * width..][..width];
                scores[at] += query.iter().zip(key).map(|(a, b)| a * b).sum::<f32>();
            }
        }, &|_, row, weights, out| {
            for at in near(row) {
                let value = &self.near_values[(at + NEAR - row) * width..][..width];
                out.iter_mut().zip(value).for_each(|(o, v)| *o += weights[at] * v);
            }
        }, &mut seen);
        self.out.apply(rows, &seen, x, After::Onto(1.0));
        norm_rows(&self.norms[0], x);
        let mut wide = Aligned::any(rows * self.widen.outputs);
        self.widen.apply(rows, x, &mut wide, After::Map(&|x| x.iter_mut().for_each(|x| *x = x.max(0.0))));
        self.narrow.apply(rows, &wide, x, After::Onto(1.0));
        norm_rows(&self.norms[1], x);
    }
}

/// Attention to 50 style tokens: keys through tanh, two heads.
struct StyleAttention { query: Linear, key: Linear, value: Linear, out: Linear }

impl StyleAttention {
    fn load(model: &Model, node: &str, weights: &str) -> Result<StyleAttention> {
        let part = |part: &str| product(model, &format!("{node}/{part}/linear/MatMul"), &format!("{weights}.{part}.linear.bias"));
        Ok(StyleAttention { query: part("W_query")?, key: part("W_key")?, value: part("W_value")?, out: part("out_fc")? })
    }
    fn memory(&self, keys: &[f32], values: &[f32]) -> Memory {
        let rows = keys.len() / self.key.inputs;
        let mut keys = apply(&self.key, rows, keys);
        keys.iter_mut().for_each(|x| *x = x.tanh());
        Memory::new(rows, 2, &keys, &apply(&self.value, rows, values))
    }
    /// x += what `memory` answers.
    fn apply(&self, rows: usize, asking: &[f32], memory: &Memory, onto: &mut [f32]) {
        let queries = apply(&self.query, rows, asking);
        let mut seen = Aligned::any(rows * self.query.outputs);
        memory.attend(rows, &queries, 1.0 / 16.0, &no_bias, &no_extra, &mut seen);
        self.out.apply(rows, &seen, onto, After::Onto(1.0));
    }
}

struct Durations { characters: Characters, first: Vec<f32>, project: Linear, hidden: Linear, slope: f32, out: Linear }

impl Durations {
    fn load(model: &Model) -> Result<Durations> {
        let (p, s) = ("tts.dp.predictor.layers", "tts.dp.sentence_encoder");
        Ok(Durations {
            characters: Characters::load(model, s, &[1; 6], 2)?,
            first: model.floats(&format!("{s}.sentence_token"))?,
            project: conv1(model, &format!("{s}.proj_out.net"), false)?,
            hidden: conv1(model, &format!("{p}.0"), true)?,
            slope: model.read_by("/predictor/activation/PRelu", 1)?.floats()?[0],
            out: conv1(model, &format!("{p}.1"), true)?,
        })
    }
    /// Seconds at speed 1.
    fn predict(&self, ids: &[usize], style: &[f32]) -> f32 {
        let rows = self.characters.encode(Some(&self.first), ids);
        let mut about = apply(&self.project, 1, &rows[..self.project.inputs]).to_vec();
        about.extend_from_slice(style);
        let hidden: Vec<f32> = apply(&self.hidden, 1, &about).iter().map(|x| if *x < 0.0 { x * self.slope } else { *x }).collect();
        apply(&self.out, 1, &hidden)[0].exp()
    }
}

struct TextEncoder { characters: Characters, keys: Vec<f32>, attention: [StyleAttention; 2], norm: LayerNorm }

impl TextEncoder {
    fn load(model: &Model) -> Result<TextEncoder> {
        let (node, weights) = ("/speech_prompted_text_encoder", "tts.ttl.speech_prompted_text_encoder");
        let attention = |i: usize| StyleAttention::load(model, &format!("{node}/attention{i}"), &format!("{weights}.attention{i}"));
        Ok(TextEncoder {
            characters: Characters::load(model, "tts.ttl.text_encoder", &[1, 1, 2, 2, 4, 4], 4)?,
            keys: model.read_by("/Expand", 0)?.floats()?,
            attention: [attention(1)?, attention(2)?],
            norm: norm(model, &format!("{weights}.norm.norm"))?,
        })
    }
    fn encode(&self, ids: &[usize], style: &[f32]) -> Aligned<f32> {
        let x = self.characters.encode(None, ids);
        let mut first = Aligned::of(&x);
        self.attention[0].apply(ids.len(), &x, &self.attention[0].memory(&self.keys, style), &mut first);
        let mut out = x; // the second answer goes onto the characters, not onto the first
        self.attention[1].apply(ids.len(), &first, &self.attention[1].memory(&self.keys, style), &mut out);
        norm_rows(&self.norm, &mut out);
        out
    }
}

/// The flow's vector field.
struct Field {
    project: Linear, frequencies: Vec<f32>, time: [Linear; 2], theta: Vec<f32>, groups: Vec<Group>, last: Vec<ConvNext>, out: Linear,
    no_text: Vec<f32>, style_keys: Vec<f32>, no_style_keys: Vec<f32>, no_style: Vec<f32>,
}
struct Group { first: Vec<ConvNext>, time: Linear, second: ConvNext, text: TextAttention, text_norm: LayerNorm, third: ConvNext, style: StyleAttention, style_norm: LayerNorm }
struct TextAttention { query: Linear, key: Linear, value: Linear, out: Linear }
const TEXT_HEADS: usize = 8;

/// What the steps of one sentence share, for each group: text and style as given, the answer to "no text", "no style".
struct Shared { groups: Vec<(Memory, Memory, Vec<f32>, Memory)>, turns: Vec<f32> }

/// Rotary positions: rows of (cos, sin) for each pair, a sequence's positions from 0 to almost 1.
fn turns(rows: usize, theta: &[f32]) -> Vec<f32> {
    (0..rows).flat_map(|row| {
        let at = row as f32 / rows as f32;
        theta.iter().flat_map(move |t| { let (sin, cos) = (at * t).sin_cos(); [cos, sin] })
    }).collect()
}
fn turn(line: &mut [f32], heads: usize, turns: &[f32]) {
    let width = line.len() / heads;
    for head in line.chunks_exact_mut(width) {
        let (a, b) = head.split_at_mut(width / 2);
        for ((a, b), t) in a.iter_mut().zip(b).zip(turns.chunks_exact(2)) { (*a, *b) = (*a * t[0] - *b * t[1], *a * t[1] + *b * t[0]); }
    }
}

impl Field {
    fn load(model: &Model) -> Result<Field> {
        let (base, node, tokens) = ("vector_estimator.tts.ttl.vector_field", "/vector_estimator/vector_field", "vector_estimator.tts.ttl.uncond_masker");
        let block = |i: usize, j: usize, d: usize| convnext(model, &format!("{base}.main_blocks.{i}.convnext.{j}"), d);
        let groups = (0..4).map(|g| {
            let (time, text, style) = (6 * g + 1, 6 * g + 3, 6 * g + 5);
            let part = |part: &str| product(model, &format!("{node}/main_blocks.{text}/attn/{part}/linear/MatMul"), &format!("{base}.main_blocks.{text}.attn.{part}.linear.bias"));
            Ok(Group {
                first: [1, 2, 4, 8].iter().enumerate().map(|(j, d)| block(6 * g, j, *d)).collect::<Result<_>>()?,
                time: product(model, &format!("{node}/main_blocks.{time}/linear/linear/MatMul"), &format!("{base}.main_blocks.{time}.linear.linear.bias"))?,
                second: block(6 * g + 2, 0, 1)?,
                text: TextAttention { query: part("W_query")?, key: part("W_key")?, value: part("W_value")?, out: part("out_fc")? },
                text_norm: norm(model, &format!("{base}.main_blocks.{text}.norm.norm"))?,
                third: block(6 * g + 4, 0, 1)?,
                style: StyleAttention::load(model, &format!("{node}/main_blocks.{style}/attention"), &format!("{base}.main_blocks.{style}.attention"))?,
                style_norm: norm(model, &format!("{base}.main_blocks.{style}.norm.norm"))?,
            })
        }).collect::<Result<_>>()?;
        Ok(Field {
            project: conv1(model, &format!("{base}.proj_in.net"), false)?,
            frequencies: model.tensor("/vector_estimator/vector_field/time_encoder/sinusoidal/Constant_3_output_0")?.floats()?,
            time: [conv1(model, &format!("{base}.time_encoder.mlp.0.linear"), true)?, conv1(model, &format!("{base}.time_encoder.mlp.2.linear"), true)?],
            theta: model.floats(&format!("{base}.main_blocks.3.attn.theta"))?,
            groups,
            last: (0..4).map(|j| convnext(model, &format!("{base}.last_convnext.convnext.{j}"), 1)).collect::<Result<_>>()?,
            out: conv1(model, &format!("{base}.proj_out.net"), false)?,
            no_text: model.floats(&format!("{tokens}.text_special_token"))?,
            style_keys: model.tensor("/vector_estimator/Expand_output_0")?.floats()?,
            no_style_keys: model.floats(&format!("{tokens}.style_key_special_token"))?,
            no_style: model.floats(&format!("{tokens}.style_value_special_token"))?,
        })
    }

    fn share(&self, text: &[f32], style: &[f32], frames: usize) -> Shared {
        let length = text.len() / self.no_text.len();
        let text_turns = turns(length, &self.theta);
        let groups = self.groups.iter().map(|group| {
            let mut keys = apply(&group.text.key, length, text);
            let across = group.text.key.outputs;
            for (row, line) in keys.chunks_exact_mut(across).enumerate() { turn(line, TEXT_HEADS, &text_turns[row * across / TEXT_HEADS..]); }
            let mut nothing = vec![0f32; group.text.out.outputs];
            group.text.out.apply(1, &apply(&group.text.value, 1, &self.no_text), &mut nothing, After::Store);
            (Memory::new(length, TEXT_HEADS, &keys, &apply(&group.text.value, length, text)), group.style.memory(&self.style_keys, style), nothing,
             group.style.memory(&self.no_style_keys, &self.no_style))
        }).collect();
        Shared { groups, turns: turns(frames, &self.theta) }
    }

    /// One step: `latent` (rows of 144) moves along the field.
    fn step(&self, latent: &mut [f32], shared: &Shared, step: usize, buffer: &mut Aligned<f32>, work: &mut Work) {
        let frames = latent.len() / LATENT;
        let (rows, width) = (2 * frames, self.project.outputs); // with text and style, then without
        let mut time: Vec<f32> = vec![0.0; 2 * self.frequencies.len()];
        for (i, f) in self.frequencies.iter().enumerate() {
            let at = step as f32 / STEPS as f32 * 1000.0 * f;
            (time[i], time[i + self.frequencies.len()]) = (at.sin(), at.cos());
        }
        let hidden: Vec<f32> = apply(&self.time[0], 1, &time).iter().map(|x| x * ((*x as f64).exp().ln_1p() as f32).tanh()).collect();
        let time = apply(&self.time[1], 1, &hidden);

        buffer.grow(rows * width);
        let x = &mut buffer[..rows * width];
        let half = frames * width;
        self.project.apply(frames, latent, &mut x[..half], After::Store);
        let edges = Edges::Repeat(frames);
        for (i, (group, (text, style, nothing, no_style))) in self.groups.iter().zip(&shared.groups).enumerate() {
            // Until the first look at the text both halves are the same: one is enough.
            let rows = if i == 0 { frames } else { rows };
            for block in &group.first { block.apply(rows, &mut x[..rows * width], edges, work); }
            let now = apply(&group.time, 1, &time);
            x[..rows * width].chunks_exact_mut(width).for_each(|line| add(line, &now));
            group.second.apply(rows, &mut x[..rows * width], edges, work);
            if i == 0 { x.copy_within(..half, half); }
            let rows = 2 * frames;

            let mut queries = apply(&group.text.query, frames, &x[..half]);
            let each = width / TEXT_HEADS;
            for (row, line) in queries.chunks_exact_mut(width).enumerate() { turn(line, TEXT_HEADS, &shared.turns[row * each..]); }
            let mut seen = Aligned::any(half);
            text.attend(frames, &queries, 1.0 / 16.0, &no_bias, &no_extra, &mut seen);
            let (with, without) = x.split_at_mut(half);
            group.text.out.apply(frames, &seen, with, After::Onto(1.0));
            without.chunks_exact_mut(width).for_each(|line| add(line, nothing));
            norm_rows(&group.text_norm, x);
            group.third.apply(rows, x, edges, work);

            let asking = x.to_vec();
            let (with, without) = x.split_at_mut(half);
            group.style.apply(frames, &asking[..half], style, with);
            group.style.apply(frames, &asking[half..], no_style, without);
            norm_rows(&group.style_norm, x);
        }
        for block in &self.last { block.apply(rows, x, edges, work); }
        let field = apply(&self.out, rows, x);
        let (with, without) = field.split_at(frames * LATENT);
        for ((z, a), b) in latent.iter_mut().zip(with).zip(without) { *z += (4.0 * a - 3.0 * b) / STEPS as f32; }
    }
}

struct Vocoder { mean: Vec<f32>, spread: Vec<f32>, embed: Linear, blocks: Vec<ConvNext>, scale: Vec<f32>, shift: Vec<f32>, wide: Linear, slope: f32, out: Linear }

/// The rows each convolution looks back on, from the piece before.
struct Past(Vec<Vec<f32>>);

impl Vocoder {
    fn load(model: &Model) -> Result<Vocoder> {
        let read = |node: &str, index: usize| model.read_by(node, index)?.floats();
        let final_norm = |index| read("/decoder/final_norm/BatchNormalization", index);
        let (weight, bias, mean, variance) = (final_norm(1)?, final_norm(2)?, final_norm(3)?, final_norm(4)?);
        let scale: Vec<f32> = weight.iter().zip(&variance).map(|(w, v)| w / (v + 1e-5).sqrt()).collect();
        // A causal convolution is a product with the frames it covers, oldest first.
        let causal = |node: &str| -> Result<Linear> {
            let weight = model.read_by(node, 1)?;
            let (outputs, channels, kernel) = (weight.shape[0], weight.shape[1], weight.shape[2]);
            let values = weight.floats()?;
            Ok(Linear::new(channels * kernel, outputs, |i, o| values[(o * channels + i % channels) * kernel + i / channels], Some(&read(node, 2)?)))
        };
        let out = model.read_by("/decoder/head/layer2/Conv", 1)?;
        let (outputs, inputs) = (out.shape[0], out.shape[1]);
        let out = out.floats()?;
        Ok(Vocoder {
            spread: read("/Mul", 1)?,
            mean: read("/Add", 1)?,
            embed: causal("/decoder/embed/net/Conv")?,
            blocks: [1, 2, 4, 1, 2, 4, 1, 1, 1, 1].iter().enumerate().map(|(i, d)| {
                let name = model.node(&format!("/decoder/convnext.{i}/pwconv1/Conv"))?.inputs[1];
                convnext(model, name.strip_suffix(".pwconv1.weight").context("the vocoder's names")?, *d)
            }).collect::<Result<_>>()?,
            shift: bias.iter().zip(&mean).zip(&scale).map(|((b, m), s)| b - m * s).collect(),
            scale,
            wide: causal("/decoder/head/layer1/net/Conv")?,
            slope: read("/decoder/head/act/PRelu", 1)?[0],
            out: Linear::new(inputs, outputs, |i, o| out[o * inputs + i], None),
        })
    }

    /// Keeps the last rows of `x` for the next piece and returns the ones kept before (at the start: the first row).
    fn swap(past: &mut Vec<f32>, x: &[f32], width: usize, reach: usize) -> Vec<f32> {
        let before = if past.is_empty() { x[..width].repeat(reach) } else { std::mem::take(past) };
        let from = before.len() + x.len() - reach * width;
        *past = if from >= before.len() { x[from - before.len()..].to_vec() } else { [&before[from..], x].concat() };
        before
    }

    /// Each row with the ones before it that a causal kernel covers.
    fn windows(before: &[f32], x: &[f32], width: usize, covered: usize) -> Vec<f32> {
        let all = [before, x].concat();
        (0..x.len() / width).flat_map(|row| all[row * width..(row + covered) * width].iter().copied()).collect()
    }

    fn render(&self, latent: &[f32], past: &mut Past) -> Aligned<f32> {
        let narrow = self.mean.len();
        if past.0.is_empty() { past.0 = vec![vec![]; self.blocks.len() + 2]; }
        let mut frames = Vec::with_capacity(latent.len());
        for row in latent.chunks_exact(LATENT) {
            for j in 0..PER_FRAME { frames.extend((0..narrow).map(|c| row[c * PER_FRAME + j] / 0.25 * self.spread[c] + self.mean[c])); }
        }
        let rows = frames.len() / narrow;
        let before = Self::swap(&mut past.0[0], &frames, narrow, 6);
        let mut x = apply(&self.embed, rows, &Self::windows(&before, &frames, narrow, 7));
        let width = self.embed.outputs;
        let mut work = Work::default();
        for (block, past) in self.blocks.iter().zip(&mut past.0[1..]) {
            let before = Self::swap(past, &x, width, block.depthwise.reach());
            block.apply(rows, &mut x, Edges::Before(&before), &mut work);
        }
        for line in x.chunks_exact_mut(width) { for ((x, s), b) in line.iter_mut().zip(&self.scale).zip(&self.shift) { *x = *x * s + b; } }
        let before = Self::swap(past.0.last_mut().expect("the head's"), &x, width, 2);
        let mut wide = Aligned::any(rows * self.wide.outputs);
        let slope = self.slope;
        self.wide.apply(rows, &Self::windows(&before, &x, width, 3), &mut wide, After::Map(&|x| x.iter_mut().for_each(|x| *x = if *x < 0.0 { *x * slope } else { *x })));
        apply(&self.out, rows, &wide)
    }
}

struct Style { text: Vec<f32>, duration: Vec<f32> }

pub struct Supertonic {
    symbols: Vec<i64>, styles: Vec<Style>, durations: Durations, text: TextEncoder, field: Field, vocoder: Vocoder,
    buffers: Mutex<(Aligned<f32>, Work)>,
}

fn flatten(value: &serde_json::Value, out: &mut Vec<f32>) {
    match value {
        serde_json::Value::Array(items) => items.iter().for_each(|item| flatten(item, out)),
        other => out.push(other.as_f64().unwrap_or(0.0) as f32),
    }
}

/// Normal noise from a seed (SplitMix64 and Box-Muller).
fn noise(seed: u64, n: usize) -> Vec<f32> {
    let mut state = seed;
    let mut uniform = || {
        state = state.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = state;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        ((z ^ (z >> 31)) >> 11) as f64 / (1u64 << 53) as f64
    };
    (0..n).map(|_| ((-2.0 * (1.0 - uniform()).ln()).sqrt() * (std::f64::consts::TAU * uniform()).cos()) as f32).collect()
}

fn random_seed() -> u64 {
    use std::hash::{BuildHasher, Hasher};
    std::collections::hash_map::RandomState::new().build_hasher().finish()
}

impl Drop for Supertonic {
    fn drop(&mut self) { crate::matrix::drop_spares(); }
}

impl Supertonic {
    pub fn load(dir: &Path) -> Result<Supertonic> {
        let _session = pool().session();
        let base = dir.join("supertonic3");
        let json = |path: &str| -> Result<serde_json::Value> {
            Ok(serde_json::from_slice(&std::fs::read(base.join(path)).with_context(|| path.to_string())?)?)
        };
        let symbols = json("onnx/unicode_indexer.json")?.as_array().context("unicode_indexer.json")?.iter().map(|x| x.as_i64().unwrap_or(-1)).collect();
        let styles = VOICES.iter().map(|(voice, _)| {
            let style = json(&format!("voice_styles/{voice}.json"))?;
            let (mut text, mut duration) = (vec![], vec![]);
            flatten(&style["style_ttl"]["data"], &mut text);
            flatten(&style["style_dp"]["data"], &mut duration);
            ensure!(text.len() == 50 * 256 && duration.len() == 8 * 16, "voice {voice}: another size");
            Ok(Style { text, duration })
        }).collect::<Result<_>>()?;
        let onnx = |name: &str| base.join("onnx").join(format!("{name}.onnx"));
        Ok(Supertonic {
            symbols, styles,
            durations: with_file(&onnx("duration_predictor"), Durations::load)?,
            text: with_file(&onnx("text_encoder"), TextEncoder::load)?,
            field: with_file(&onnx("vector_estimator"), Field::load)?,
            vocoder: with_file(&onnx("vocoder"), Vocoder::load)?,
            buffers: Mutex::default(),
        })
    }

    /// Brings weights and code into memory with a short sentence.
    pub fn warm_up(&self) {
        if let Ok(ids) = self.ids("Ready.", "en") {
            self.synthesize(&ids, &self.styles[0], 1.05, &|n| noise(1, n), &AtomicBool::new(false), &mut |_| {});
        }
    }

    fn ids(&self, text: &str, language: &str) -> Result<Vec<usize>> {
        let last = self.durations.characters.embedding.len() / self.durations.characters.width;
        // A character the model does not know has index -1: the table's last row.
        Ok(text::prepare(text, language).chars().filter_map(|c| self.symbols.get(c as usize)).map(|id| if *id < 0 { last - 1 } else { *id as usize }).collect())
    }

    /// `noise(n)`: the n starting values, channel by channel ([144][frames]).
    fn synthesize(&self, ids: &[usize], style: &Style, speed: f32, noise: &dyn Fn(usize) -> Vec<f32>, stop: &AtomicBool, sink: Sink) {
        let _session = pool().session();
        let seconds = self.durations.predict(ids, &style.duration) / speed;
        let samples = (SAMPLE_RATE as f64 * seconds as f64) as usize;
        let hop = HOP * PER_FRAME;
        let frames = samples.div_ceil(hop).max(1);
        if stop.load(Relaxed) { return; }
        let text = self.text.encode(ids, &style.text);
        let start = noise(LATENT * frames);
        let mut latent: Vec<f32> = (0..frames * LATENT).map(|i| start[i % LATENT * frames + i / LATENT]).collect();
        let shared = self.field.share(&text, &style.text, frames);
        let mut buffers = self.buffers.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let (buffer, work) = &mut *buffers;
        for step in 0..STEPS {
            if stop.load(Relaxed) { return; }
            self.field.step(&mut latent, &shared, step, buffer, work);
        }
        let (mut past, mut left) = (Past(vec![]), samples);
        let first = self.vocoder.render(&latent[..frames.min(FIRST) * LATENT], &mut past);
        if frames <= FIRST {
            sink(&first[..left.min(first.len())]);
            return;
        }
        let cut = first.len() / SEAM * SEAM;
        sink(&first[..cut]);
        left -= cut;
        if stop.load(Relaxed) { return; }
        let rest = [&first[cut..], &self.vocoder.render(&latent[FIRST * LATENT..], &mut past)].concat();
        if !stop.load(Relaxed) { sink(&rest[..left.min(rest.len())]); }
    }
}

impl Tts for Supertonic {
    fn say(&self, sentence: &Sentence, stop: &AtomicBool, sink: Sink) -> Result<()> {
        let voice = VOICES.iter().position(|(id, _)| *id == sentence.voice).context("unknown voice")?;
        ensure!(LANGUAGES.iter().any(|(code, _)| *code == sentence.language), "unknown language");
        let ids = self.ids(sentence.text, sentence.language)?;
        let seed = sentence.seed.unwrap_or_else(random_seed);
        self.synthesize(&ids, &self.styles[voice], sentence.speed, &|n| noise(seed, n), stop, sink);
        Ok(())
    }
}

/// Against the published graphs under ONNX Runtime: PI_SPEECH_MODELS (the model folder), PI_SPEECH_REFERENCE (a folder
/// of tensors, each file named case.part, of little-endian floats, `ids` of 64-bit integers).
#[cfg(test)]
pub(crate) mod reference {
    use super::*;

    pub fn read(name: &str) -> Vec<f32> {
        let path = Path::new(&std::env::var("PI_SPEECH_REFERENCE").unwrap()).join(name);
        std::fs::read(&path).unwrap_or_else(|e| panic!("{path:?}: {e}")).chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect()
    }
    /// Signal to noise in dB.
    pub fn snr(want: &[f32], got: &[f32]) -> f64 {
        assert_eq!(want.len(), got.len());
        let signal: f64 = want.iter().map(|x| (*x as f64).powi(2)).sum();
        let noise: f64 = want.iter().zip(got).map(|(a, b)| (*a as f64 - *b as f64).powi(2)).sum();
        10.0 * (signal / noise.max(1e-300)).log10()
    }
    /// [channels][time] to rows of time.
    fn turned(x: &[f32], channels: usize) -> Vec<f32> { let n = x.len() / channels; (0..x.len()).map(|i| x[i % channels * n + i / channels]).collect() }

    #[test]
    #[ignore = "needs PI_SPEECH_MODELS, PI_SPEECH_REFERENCE"]
    fn matches_the_reference() {
        needs!("PI_SPEECH_MODELS", "PI_SPEECH_REFERENCE");
        let start = std::time::Instant::now();
        let tts = Supertonic::load(Path::new(&std::env::var("PI_SPEECH_MODELS").unwrap())).unwrap();
        println!("{} threads, {:?}; loaded in {:.0} ms", pool().threads, crate::simd::level(), start.elapsed().as_secs_f64() * 1e3);
        let style = &tts.styles[0];
        for case in ["short", "medium", "long"] {
            let path = std::env::var("PI_SPEECH_REFERENCE").unwrap();
            let text = std::fs::read_to_string(format!("{path}/{case}.txt")).unwrap();
            let ids: Vec<usize> = std::fs::read(format!("{path}/{case}.ids")).unwrap().chunks_exact(8).map(|b| i64::from_le_bytes(b.try_into().unwrap()) as usize).collect();
            assert_eq!(tts.ids(&text, "en").unwrap(), ids);
            let _session = pool().session();
            let duration = tts.durations.predict(&ids, &style.duration);
            let encoded = tts.text.encode(&ids, &style.text);
            let mut latent = turned(&read(&format!("{case}.noise")), LATENT);
            let shared = tts.field.share(&turned(&read(&format!("{case}.text")), 256), &style.text, latent.len() / LATENT);
            print!("{case}: duration {:.2e}, text {:.0} dB, steps", duration / read(&format!("{case}.duration"))[0] - 1.0, snr(&turned(&read(&format!("{case}.text")), 256), &encoded));
            let (mut buffer, mut work) = (Aligned::default(), Work::default());
            let mut worst = f64::MAX;
            for step in 0..STEPS {
                tts.field.step(&mut latent, &shared, step, &mut buffer, &mut work);
                let quality = snr(&turned(&read(&format!("{case}.step{step}")), LATENT), &latent);
                worst = worst.min(quality);
                print!(" {quality:.0}");
            }
            let last = turned(&read(&format!("{case}.step4")), LATENT);
            let whole = tts.vocoder.render(&last, &mut Past(vec![]));
            let mut past = Past(vec![]);
            let pieces: Vec<f32> = last.chunks(7 * LATENT).flat_map(|piece| tts.vocoder.render(piece, &mut past).to_vec()).collect();
            let want = read(&format!("{case}.wav32"));
            println!(" dB, vocoder {:.0} dB, in pieces {:.0} dB", snr(&want, &whole), snr(&want, &pieces));
            assert!(rounds() || (worst > 80.0 && snr(&want, &whole) > 80.0 && snr(&want, &pieces) > 80.0));
            let noise = read(&format!("{case}.noise"));
            let mut said = vec![];
            tts.synthesize(&ids, style, 1.05, &|_| noise.clone(), &AtomicBool::new(false), &mut |chunk| said.extend_from_slice(chunk));
            println!("  whole sentence {} samples, {:.0} dB", said.len(), snr(&want[..said.len()], &said));
        }
    }

    /// Whole sentences: PI_SPEECH_CASES/cases.json lists {voice, language, speed, text}; NNN.noise and NNN.audio are what
    /// the reference implementation started from and made. What is said here goes to PI_SPEECH_SAID, if set.
    #[test]
    #[ignore = "needs PI_SPEECH_MODELS, PI_SPEECH_CASES"]
    fn says_the_cases() {
        needs!("PI_SPEECH_MODELS", "PI_SPEECH_CASES");
        let dir = std::env::var("PI_SPEECH_CASES").unwrap();
        let tts = Supertonic::load(Path::new(&std::env::var("PI_SPEECH_MODELS").unwrap())).unwrap();
        let cases: Vec<serde_json::Value> = serde_json::from_slice(&std::fs::read(format!("{dir}/cases.json")).unwrap()).unwrap();
        let floats = |file: String| -> Vec<f32> { std::fs::read(file).unwrap().chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect() };
        let mut all = vec![];
        for (i, case) in cases.iter().enumerate() {
            let (noise, want) = (floats(format!("{dir}/{i:03}.noise")), floats(format!("{dir}/{i:03}.audio")));
            let voice = VOICES.iter().position(|(id, _)| *id == case["voice"]).unwrap();
            let ids = tts.ids(case["text"].as_str().unwrap(), case["language"].as_str().unwrap()).unwrap();
            let mut said = vec![];
            tts.synthesize(&ids, &tts.styles[voice], case["speed"].as_f64().unwrap() as f32, &|n| { assert_eq!(n, noise.len()); noise.clone() },
                           &AtomicBool::new(false), &mut |chunk| said.extend_from_slice(chunk));
            let length = said.len().min(want.len());
            if let Ok(to) = std::env::var("PI_SPEECH_SAID") {
                std::fs::write(format!("{to}/{i:03}.f32"), said.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>()).unwrap();
            }
            all.push((snr(&want[..length], &said[..length]), said.len() as i64 - want.len() as i64, case["text"].as_str().unwrap().chars().take(30).collect::<String>()));
        }
        all.sort_by(|a, b| a.0.total_cmp(&b.0));
        println!("{} sentences: worst {:.0} dB, middle {:.0} dB; other lengths: {:?}", all.len(), all[0].0, all[all.len() / 2].0, all.iter().filter(|x| x.1 != 0).map(|x| x.1).collect::<Vec<_>>());
        for x in &all[..5] { println!("  {:.0} dB, {} samples more: {}", x.0, x.1, x.2); }
        assert!(all.iter().all(|x| x.1 == 0) && (rounds() || all[0].0 > 50.0)); // 8 bits: another waveform of the same speech
    }
}

#[cfg(test)]
mod speed {
    use super::*;
    use std::time::{Duration, Instant};

    /// Times to the first chunk and to the end, with a pause before each as in a conversation.
    #[test]
    #[ignore = "needs PI_SPEECH_MODELS, PI_SPEECH_MEASURE"]
    fn speed() {
        needs!("PI_SPEECH_MODELS", "PI_SPEECH_MEASURE");
        let tts = Supertonic::load(Path::new(&std::env::var("PI_SPEECH_MODELS").unwrap())).unwrap();
        println!("{} threads, {:?}", pool().threads, crate::simd::level());
        let runs: usize = std::env::var("RUNS").ok().and_then(|x| x.parse().ok()).unwrap_or(9);
        for (name, text) in [("short", "Okay, I'll look at it."),
            ("medium", "The build failed because the lock file is out of date, so I'm going to regenerate it and run the tests again."),
            ("long", "I checked the deployment logs from this morning, and it looks like the server restarted twice because the health check timed out while the database was still replaying its journal, which means nothing is actually broken, but we should probably raise the timeout before the next release.")] {
            let mut times: Vec<(f64, f64)> = (0..runs).map(|_| {
                std::thread::sleep(Duration::from_millis(400));
                let (start, mut first) = (Instant::now(), None);
                tts.say(&Sentence { text, voice: "F1", speed: 1.05, language: "en", seed: Some(1) }, &AtomicBool::new(false), &mut |_| {
                    first.get_or_insert(start.elapsed().as_secs_f64() * 1e3);
                }).unwrap();
                (first.unwrap(), start.elapsed().as_secs_f64() * 1e3)
            }).collect();
            times.sort_by(|a, b| a.1.total_cmp(&b.1));
            let (middle, best) = (times[runs / 2], times[0]);
            println!("{name:7} first {:5.0} ms, all {:5.0} ms (best {:.0}, {:.0})", middle.0, middle.1, best.0, best.1);
        }
    }
}

#[cfg(all(test, target_os = "linux"))]
mod memory {
    use super::*;

    fn status(what: &str) -> usize {
        let text = std::fs::read_to_string("/proc/self/status").unwrap();
        text.lines().find(|l| l.starts_with(what)).unwrap().split_whitespace().nth(1).unwrap().parse::<usize>().unwrap() / 1024
    }

    #[test]
    #[ignore = "needs PI_SPEECH_MODELS, PI_SPEECH_MEASURE"]
    fn memory() {
        needs!("PI_SPEECH_MODELS", "PI_SPEECH_MEASURE");
        let dir = std::env::var("PI_SPEECH_MODELS").unwrap();
        println!("before {} MB", status("VmRSS"));
        let start = std::time::Instant::now();
        let tts = crate::load_tts(Path::new(&dir)).unwrap();
        println!("Supertonic after {:.0} ms: {} MB", start.elapsed().as_secs_f64() * 1e3, status("VmRSS"));
        let start = std::time::Instant::now();
        let stt = crate::load_stt(Path::new(&dir)).unwrap();
        println!("Parakeet too after {:.0} ms: {} MB, peak {} MB", start.elapsed().as_secs_f64() * 1e3, status("VmRSS"), status("VmHWM"));
        stt.transcribe(&vec![0.01; 30 * 16_000], &AtomicBool::new(false)).unwrap();
        println!("after 30 s of audio: {} MB, peak {} MB", status("VmRSS"), status("VmHWM"));
        drop((tts, stt));
        println!("dropped: {} MB", status("VmRSS"));
    }
}

#[cfg(test)]
mod lines {
    use super::*;

    /// Says each line of PI_SPEECH_LINES, {language, voice, text, seed} in JSON, into PI_SPEECH_SAID/NNNN.f32 (44.1 kHz
    /// floats); PI_SPEECH_SEED is added to every seed. For comparing precisions by voice and language.
    #[test]
    #[ignore = "needs PI_SPEECH_MODELS, PI_SPEECH_LINES, PI_SPEECH_SAID"]
    fn says_lines() {
        needs!("PI_SPEECH_MODELS", "PI_SPEECH_LINES", "PI_SPEECH_SAID");
        let var = |name: &str| std::env::var(name).unwrap();
        let tts = crate::load_tts(Path::new(&var("PI_SPEECH_MODELS"))).unwrap();
        let more: u64 = std::env::var("PI_SPEECH_SEED").ok().and_then(|x| x.parse().ok()).unwrap_or(0);
        for (i, line) in std::fs::read_to_string(var("PI_SPEECH_LINES")).unwrap().lines().enumerate() {
            let line: serde_json::Value = serde_json::from_str(line).unwrap();
            let of = |name: &str| line[name].as_str().unwrap();
            let mut said: Vec<u8> = vec![];
            let sentence = Sentence { text: of("text"), voice: of("voice"), language: of("language"), speed: 1.05, seed: Some(line["seed"].as_u64().unwrap() + more) };
            tts.say(&sentence, &AtomicBool::new(false), &mut |x| said.extend(x.iter().flat_map(|x| x.to_le_bytes()))).unwrap();
            std::fs::write(format!("{}/{i:04}.f32", var("PI_SPEECH_SAID")), said).unwrap();
        }
    }
}

#[cfg(test)]
mod together {
    use super::*;

    /// Speaking and hearing at once take turns on the pool: both say and hear what they do alone.
    #[test]
    #[ignore = "needs PI_SPEECH_MODELS, PI_SPEECH_REFERENCE"]
    fn speaks_while_it_hears() {
        needs!("PI_SPEECH_MODELS", "PI_SPEECH_REFERENCE");
        let dir = std::env::var("PI_SPEECH_MODELS").unwrap();
        let (tts, stt) = (crate::load_tts(Path::new(&dir)).unwrap(), crate::load_stt(Path::new(&dir)).unwrap());
        let say = || {
            let mut said = vec![];
            tts.say(&Sentence { text: "The build is green again.", voice: "M1", speed: 1.05, language: "en", seed: Some(3) }, &AtomicBool::new(false), &mut |x| said.extend_from_slice(x)).unwrap();
            said
        };
        let audio = reference::read("medium.audio");
        let hear = || stt.transcribe(&audio, &AtomicBool::new(false)).unwrap();
        let (said, heard) = (say(), hear());
        let start = std::time::Instant::now();
        std::thread::scope(|scope| {
            scope.spawn(|| for _ in 0..12 { assert!(say() == said); });
            for _ in 0..3 { scope.spawn(|| for _ in 0..4 { assert_eq!(hear(), heard); }); }
            scope.spawn(|| for _ in 0..20 {
                let stop = AtomicBool::new(false);
                std::thread::scope(|inner| { inner.spawn(|| { std::thread::sleep(std::time::Duration::from_millis(15)); stop.store(true, Relaxed); }); let _ = stt.transcribe(&audio, &stop).unwrap(); });
            });
        });
        println!("12 sentences and 12 utterances at once, 20 decodes cut short: {:.0} ms", start.elapsed().as_secs_f64() * 1e3);
    }
}
