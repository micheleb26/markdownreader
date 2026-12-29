#!/usr/bin/env bash
# Eseguito DENTRO il container: copia i sorgenti (montati in sola lettura in /src),
# installa le dipendenze JS, esegue i test e compila senza creare pacchetti.
set -euo pipefail
mkdir -p /work/app
tar -C /src --exclude=./node_modules --exclude=./dist --exclude=./src-tauri/target --exclude=./src-tauri/gen --exclude=./out -cf - . | tar -C /work/app -xf -
cd /work/app
export CARGO_TARGET_DIR=/work/target CARGO_BUILD_JOBS=4
npm ci --no-audit --no-fund
npm test
(cd src-tauri && cargo test --lib)
npx tauri build --no-bundle
mkdir -p /src/out/linux
cp /work/target/release/markdown-reader /src/out/linux/
file /src/out/linux/markdown-reader
