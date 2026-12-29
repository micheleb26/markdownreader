#!/usr/bin/env bash
# Eseguito DENTRO il container (vedi scripts/build-packages.ps1). Sorgenti in /src (sola
# lettura), risultati in /out: un albero `root/` (usr/...) e il tar.gz per l'architettura.
set -euo pipefail
ARCH="${1:?uso: packages-build.sh amd64|arm64}"

mkdir -p /work/app
tar -C /src --exclude=./node_modules --exclude=./dist --exclude=./src-tauri/target --exclude=./src-tauri/gen --exclude=./out -cf - . | tar -C /work/app -xf -
cd /work/app
export CARGO_TARGET_DIR=/work/target CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-4}"
npm ci --no-audit --no-fund

target_args=()
bundle_dir="$CARGO_TARGET_DIR/release/bundle/deb"
if [ "$ARCH" = arm64 ]; then
  export CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_LINKER=aarch64-linux-gnu-gcc
  export CC_aarch64_unknown_linux_gnu=aarch64-linux-gnu-gcc
  export PKG_CONFIG_ALLOW_CROSS=1
  export PKG_CONFIG_LIBDIR=/usr/lib/aarch64-linux-gnu/pkgconfig:/usr/share/pkgconfig
  target_args=(--target aarch64-unknown-linux-gnu)
  bundle_dir="$CARGO_TARGET_DIR/aarch64-unknown-linux-gnu/release/bundle/deb"
else
  # Limite generico più largo: nel container il rendering dei documenti grandi può superare i 5 s.
  npm test -- --testTimeout=30000
  (cd src-tauri && cargo test --lib)
fi

# Il .deb di Tauri serve solo da sorgente del layout (eseguibile, .desktop, icone, guida):
# i pacchetti veri, con le dipendenze di ogni distribuzione, li crea nfpm.
rm -rf "$bundle_dir"
npx tauri build "${target_args[@]}" --bundles deb
rm -rf "/out/$ARCH" && mkdir -p "/out/$ARCH/root"
dpkg-deb -x "$bundle_dir"/*.deb "/out/$ARCH/root"
chmod -R u=rwX,go=rX "/out/$ARCH/root"
file "/out/$ARCH/root/usr/bin/markdown-reader"
