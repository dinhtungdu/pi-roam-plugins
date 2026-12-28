#!/bin/sh
# Builds voice mode's speech server for this machine into the plugin's bin/, which Git leaves out. It needs Rust
# (`brew install rustup && rustup default stable`) and takes a minute or two. Pi takes the new one by itself.
set -eu
cd "$(dirname "$0")"
PATH="/opt/homebrew/opt/rustup/bin:$HOME/.cargo/bin:$PATH"
cargo build --release --locked -p pi-speech
built=$(cargo metadata --no-deps --format-version 1 | sed 's/.*"target_directory":"\([^"]*\)".*/\1/')/release/pi-speech
mkdir -p ../bin
cp "$built" ../bin/pi-speech.new
mv ../bin/pi-speech.new ../bin/pi-speech
echo "Built packages/dictation/bin/pi-speech"
