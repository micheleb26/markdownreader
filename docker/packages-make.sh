#!/bin/sh
# Eseguito DENTRO l'immagine goreleaser/nfpm: crea deb, rpm e pacchetto Arch.
set -eu
ARCH="$1"
export PKG_ARCH="$ARCH" PKG_VERSION="$2"
mkdir -p /out/dist
cd "/out/$ARCH"
for format in deb rpm archlinux; do
  nfpm package -f /src/packaging/linux/nfpm.yaml -p "$format" -t /out/dist/
done
