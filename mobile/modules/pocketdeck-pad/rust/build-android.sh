#!/bin/sh
# Builds libpad_core.so for arm64-v8a into $1/arm64-v8a. Needs cargo-ndk and ANDROID_NDK_HOME.
set -eu
if [ "$#" -ne 1 ]; then
  echo "usage: $0 <jniLibs dir>" >&2
  exit 2
fi
mkdir -p "$1"
out=$(cd "$1" && pwd)
cd "$(dirname "$0")"
# 16 KB pages: Android 15 devices refuse 4 KB-aligned libraries.
export CARGO_TARGET_AARCH64_LINUX_ANDROID_RUSTFLAGS="-C link-arg=-Wl,-z,max-page-size=16384"
cargo ndk -t arm64-v8a -o "$out" build --release --locked -p pad-core
