//! What Supertonic's reference implementation does to a text before it reads it (its py/helper.py, `_preprocess_text`).

use unicode_normalization::UnicodeNormalization;

fn is_emoji(c: char) -> bool {
    matches!(c as u32, 0x1f600..=0x1f64f | 0x1f300..=0x1f5ff | 0x1f680..=0x1f6ff | 0x1f700..=0x1f77f | 0x1f780..=0x1f7ff | 0x1f800..=0x1f8ff
        | 0x1f900..=0x1f9ff | 0x1fa00..=0x1fa6f | 0x1fa70..=0x1faff | 0x2600..=0x26ff | 0x2700..=0x27bf | 0x1f1e6..=0x1f1ff)
}

/// Python's `\s` for str patterns: Unicode white space and the four separators U+001C to U+001F.
fn is_space(c: char) -> bool { c.is_whitespace() || ('\u{1c}'..='\u{1f}').contains(&c) }

pub fn prepare(text: &str, language: &str) -> String {
    let mut out = String::new();
    for c in text.nfkd().filter(|c| !is_emoji(*c)) {
        match c {
            '–' | '‑' | '—' => out.push('-'),
            '_' | '[' | ']' | '|' | '/' | '#' | '→' | '←' => out.push(' '),
            '\u{201c}' | '\u{201d}' => out.push('"'),
            '\u{2018}' | '\u{2019}' | '´' | '`' => out.push('\''),
            '♥' | '☆' | '♡' | '©' | '\\' => {}
            '@' => out.push_str(" at "),
            c => out.push(c),
        }
    }
    let mut out = out.replace("e.g.,", "for example, ").replace("i.e.,", "that is, ");
    for mark in [",", ".", "!", "?", ";", ":", "'"] { out = out.replace(&format!(" {mark}"), mark); }
    for quote in ["\"", "'"] {
        let twice = quote.repeat(2);
        while out.contains(&twice) { out = out.replace(&twice, quote); }
    }
    let mut out = out.split(is_space).filter(|word| !word.is_empty()).collect::<Vec<_>>().join(" ");
    if !out.ends_with(['.', '!', '?', ';', ':', ',', '\'', '"', ')', ']', '}', '…', '。', '」', '』', '】', '〉', '》', '›', '»']) { out.push('.'); }
    format!("<{language}>{out}</{language}>")
}

#[cfg(test)]
mod tests {
    #[test]
    fn prepares_as_the_reference() {
        let is = |text: &str, want: &str| assert_eq!(super::prepare(text, "en"), format!("<en>{want}</en>"));
        is("Hello  world", "Hello world.");
        is("“Hi” — it’s me 😀!", "\"Hi\" - it's me!");
        is("a_b/c [d] #1 @home", "a b c d 1 at home.");
        is("e.g., this , and that .", "for example, this, and that.");
        is("caf\u{e9}", "cafe\u{301}.");
    }
}
