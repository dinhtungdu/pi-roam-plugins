//! Reads .gguf files (ggml's format, version 3): numbers and texts about the model, and its tensors.

use crate::onnx::done_with;
use anyhow::{bail, ensure, Context, Result};
use std::collections::HashMap;
use std::path::Path;

pub struct Tensor<'a> { pub shape: Vec<usize>, pub kind: Kind, pub bytes: &'a [u8] }
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind { F32, F16, /// Blocks of 32 numbers: a half-precision scale and 32 signed bytes.
    Q8 }
pub enum Value { Number(f64), Texts(Vec<String>), Other }
pub struct Model<'a> { values: HashMap<String, Value>, tensors: HashMap<String, Tensor<'a>> }

struct Bytes<'a>(&'a [u8]);
impl<'a> Bytes<'a> {
    fn take(&mut self, n: usize) -> Result<&'a [u8]> {
        ensure!(n <= self.0.len(), "a truncated file");
        let (head, rest) = self.0.split_at(n);
        self.0 = rest;
        Ok(head)
    }
    fn u32(&mut self) -> Result<u32> { Ok(u32::from_le_bytes(self.take(4)?.try_into()?)) }
    fn u64(&mut self) -> Result<u64> { Ok(u64::from_le_bytes(self.take(8)?.try_into()?)) }
    fn text(&mut self) -> Result<String> { let n = self.u64()? as usize; Ok(String::from_utf8_lossy(self.take(n)?).into_owned()) }
    fn value(&mut self, kind: u32) -> Result<Value> {
        Ok(match kind {
            0 => Value::Number(self.take(1)?[0] as f64),
            1 => Value::Number(self.take(1)?[0] as i8 as f64),
            2 => Value::Number(u16::from_le_bytes(self.take(2)?.try_into()?) as f64),
            3 => Value::Number(i16::from_le_bytes(self.take(2)?.try_into()?) as f64),
            4 => Value::Number(self.u32()? as f64),
            5 => Value::Number(self.u32()? as i32 as f64),
            6 => Value::Number(f32::from_bits(self.u32()?) as f64),
            7 => Value::Number(self.take(1)?[0] as f64),
            8 => { self.text()?; Value::Other }
            9 => {
                let (of, n) = (self.u32()?, self.u64()?);
                if of == 8 { return Ok(Value::Texts((0..n).map(|_| self.text()).collect::<Result<_>>()?)); }
                for _ in 0..n { self.value(of)?; }
                Value::Other
            }
            10 => Value::Number(self.u64()? as f64),
            11 => Value::Number(self.u64()? as i64 as f64),
            12 => Value::Number(f64::from_bits(self.u64()?)),
            other => bail!("a damaged file (value type {other})"),
        })
    }
}

fn half(bits: u16) -> f32 {
    let (sign, exponent, fraction) = ((bits as u32 & 0x8000) << 16, bits as u32 >> 10 & 31, bits as u32 & 1023);
    match exponent {
        0 => f32::from_bits(sign | (fraction as f32 * 2f32.powi(-24)).to_bits()),
        31 => f32::from_bits(sign | 0x7f80_0000 | fraction << 13),
        _ => f32::from_bits(sign | (exponent + 112) << 23 | fraction << 13),
    }
}

pub const BLOCK: usize = 32;
const BLOCK_BYTES: usize = 34;

impl Tensor<'_> {
    pub fn floats(&self) -> Vec<f32> {
        let out = match self.kind {
            Kind::F32 => self.bytes.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect(),
            Kind::F16 => self.bytes.chunks_exact(2).map(|b| half(u16::from_le_bytes([b[0], b[1]]))).collect(),
            Kind::Q8 => self.bytes.chunks_exact(BLOCK_BYTES).flat_map(|b| { let scale = half(u16::from_le_bytes([b[0], b[1]])); b[2..].iter().map(move |x| *x as i8 as f32 * scale) }).collect(),
        };
        self.done();
        out
    }
    /// Its bytes in the file are not needed any more.
    pub fn done(&self) { done_with(self.bytes); }
    /// The scale and the 32 bytes of block `index`, counted along the rows.
    pub fn block(&self, index: usize) -> (f32, &[u8]) {
        let b = &self.bytes[index * BLOCK_BYTES..(index + 1) * BLOCK_BYTES];
        (half(u16::from_le_bytes([b[0], b[1]])), &b[2..])
    }
}

impl<'a> Model<'a> {
    fn parse(all: &'a [u8]) -> Result<Model<'a>> {
        let mut b = Bytes(all);
        ensure!(b.take(4)? == b"GGUF" && b.u32()? == 3, "not a GGUF file of version 3");
        let (tensors, values) = (b.u64()?, b.u64()?);
        let values: HashMap<String, Value> = (0..values).map(|_| { let name = b.text()?; let kind = b.u32()?; Ok((name, b.value(kind)?)) }).collect::<Result<_>>()?;
        let listed: Vec<(String, Vec<usize>, u32, usize)> = (0..tensors).map(|_| {
            let (name, dimensions) = (b.text()?, b.u32()?);
            let shape = (0..dimensions).map(|_| Ok(b.u64()? as usize)).collect::<Result<_>>()?;
            Ok((name, shape, b.u32()?, b.u64()? as usize))
        }).collect::<Result<_>>()?;
        let align = match values.get("general.alignment") { Some(Value::Number(n)) => *n as usize, _ => 32 };
        let data = &all[(all.len() - b.0.len()).next_multiple_of(align).min(all.len())..];
        let tensors = listed.into_iter().map(|(name, shape, kind, at)| {
            let count: usize = shape.iter().product();
            let (kind, size) = match kind {
                0 => (Kind::F32, count * 4),
                1 => (Kind::F16, count * 2),
                8 => (Kind::Q8, count / BLOCK * BLOCK_BYTES),
                other => bail!("{name}: numbers of type {other}"),
            };
            let bytes = data.get(at..at + size).with_context(|| format!("{name}: a truncated file"))?;
            Ok((name, Tensor { shape, kind, bytes }))
        }).collect::<Result<_>>()?;
        Ok(Model { values, tensors })
    }
    pub fn tensor(&self, name: &str) -> Result<&Tensor<'a>> { self.tensors.get(name).with_context(|| format!("no weights {name}")) }
    pub fn floats(&self, name: &str) -> Result<Vec<f32>> { Ok(self.tensor(name)?.floats()) }
    pub fn number(&self, name: &str) -> Result<f64> { match self.values.get(name) { Some(Value::Number(n)) => Ok(*n), _ => bail!("no {name}") } }
    pub fn texts(&self, name: &str) -> Result<&[String]> { match self.values.get(name) { Some(Value::Texts(t)) => Ok(t), _ => bail!("no {name}") } }
}

/// Maps a model file for the time of `load`.
pub fn with_file<T>(path: &Path, load: impl FnOnce(&Model) -> Result<T>) -> Result<T> {
    let run = || {
        let file = std::fs::File::open(path)?;
        // Sound as long as nobody writes the file meanwhile: the server puts whole files in place by renaming.
        let bytes = unsafe { memmap2::Mmap::map(&file)? };
        load(&Model::parse(&bytes)?)
    };
    run().with_context(|| path.display().to_string())
}

#[cfg(test)]
mod tests {
    #[test]
    fn halves() {
        for (bits, want) in [(0x3c00, 1.0), (0xc000, -2.0), (0x3555, 0.333_251_95), (0x0001, 5.960_464_5e-8), (0x8000, -0.0), (0x7bff, 65504.0), (0x03ff, 6.097_555e-5)] {
            assert_eq!(super::half(bits).to_bits(), (want as f32).to_bits(), "{bits:x}");
        }
    }
}
