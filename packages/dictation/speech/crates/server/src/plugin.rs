//! Whole utterances are written down by the plugin that started this server, where it says so: it has the one Cohere
//! Transcribe on this machine, which its dictation uses too. `VOICE_WRITER` is its address here and `VOICE_WRITER_TOKEN`
//! what it asks for. It takes 16 kHz PCM16LE and answers the text. Interims stay Parakeet's: they have to be there while
//! somebody still speaks.

use crate::speech::pcm16;
use anyhow::{ensure, Result};
use std::time::Duration;

/// Its model may have to be loaded first, from a cold disk.
const ANSWER: Duration = Duration::from_secs(120);

/// The text of `samples` by the plugin; `None` where there is none to ask. Blocking.
pub fn written(samples: &[f32]) -> Option<Result<String>> {
    let set = |name: &str| std::env::var(name).ok().filter(|value| !value.is_empty());
    Some(ask(&set("VOICE_WRITER")?, &set("VOICE_WRITER_TOKEN").unwrap_or_default(), &pcm16(samples, 0)))
}

fn ask(url: &str, token: &str, sound: &[u8]) -> Result<String> {
    let mut answer = ureq::post(url)
        .config()
        .timeout_global(Some(ANSWER))
        .http_status_as_error(false)
        .build()
        .header("Authorization", format!("Bearer {token}"))
        .send(sound)?;
    let said = answer.body_mut().read_to_string()?;
    ensure!(answer.status() == 200, "it answered {}: {}", answer.status(), said.chars().take(300).collect::<String>());
    Ok(said.split_whitespace().collect::<Vec<_>>().join(" "))
}
