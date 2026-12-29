#!/bin/sh
# Eseguito DENTRO un container Void Linux: crea il pacchetto xbps e il tar.gz generico.
set -eu
ARCH="$1"; VERSION="$2"
case "$ARCH" in amd64) xarch=x86_64 ;; *) xarch=aarch64 ;; esac
tar --owner=0 --group=0 -czf "/out/dist/markdown-reader-$VERSION-linux-$xarch.tar.gz" -C "/out/$ARCH/root" usr
cp -a "/out/$ARCH/root" /tmp/root
install -Dm644 /src/LICENSE /tmp/root/usr/share/licenses/markdown-reader/LICENSE
cd /out/dist
xbps-create -A "$xarch" -n "markdown-reader-${VERSION}_1" \
  -s "Lightweight desktop Markdown reader with no telemetry" \
  -l MIT -m michele.b26 -D "libwebkit2gtk41>=0 gtk+3>=0" /tmp/root
