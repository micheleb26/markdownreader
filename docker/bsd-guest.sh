#!/bin/sh
# Eseguito DENTRO la VM BSD: installa le dipendenze, compila, crea il pacchetto nativo e il
# tar.gz, installa il pacchetto e avvia l'app su un display virtuale.
# Uso: bsd-guest.sh <cartella di lavoro>   (dalla radice dei sorgenti, con dist/ già compilata)
set -eu
WORK="$1"
SRC=$(pwd)
OS=$(uname -s)
REL=$(uname -r | cut -d- -f1)
VERSION=$(sed -n 's/.*"version": "\([^"]*\)".*/\1/p' src-tauri/tauri.conf.json | head -1)
DESC="Lightweight, open source desktop Markdown reader with no telemetry."
DIST="$WORK/dist"; STAGE="$WORK/stage"
rm -rf "$DIST" "$STAGE"; mkdir -p "$DIST"
export CARGO_HOME="$WORK/cargo" CARGO_TARGET_DIR="$WORK/target"
# Pochi job: la macchina virtuale ha memoria limitata.
export CARGO_BUILD_JOBS=2

case "$OS" in
  FreeBSD)
    PREFIX=/usr/local
    export ASSUME_ALWAYS_YES=yes
    pkg update
    pkg install rust pkgconf webkit2-gtk_41 gtk3 xorg-vfbserver ;;
  OpenBSD)
    PREFIX=/usr/local
    export PKG_PATH="https://cdn.openbsd.org/pub/OpenBSD/$REL/packages/amd64/"
    pkg_add -I rust webkitgtk41 gtk+3
    ulimit -d unlimited 2>/dev/null || ulimit -d "$(ulimit -H -d)" ;;
  NetBSD)
    PREFIX=/usr/pkg
    export PKG_PATH="https://cdn.netbsd.org/pub/pkgsrc/packages/NetBSD/amd64/$REL/All"
    export PATH="$PATH:/usr/pkg/bin:/usr/pkg/sbin:/usr/X11R7/bin"
    export PKG_CONFIG_PATH=/usr/pkg/lib/pkgconfig:/usr/X11R7/lib/pkgconfig
    # Le librerie di pkgsrc e X11 non sono nel percorso di ricerca predefinito.
    export RUSTFLAGS="-C link-arg=-Wl,-R/usr/pkg/lib -C link-arg=-Wl,-R/usr/X11R7/lib -L /usr/pkg/lib -L /usr/X11R7/lib"
    pkg_add rust pkgconf webkit-gtk41 gtk3+ ;;
esac

(cd src-tauri && cargo build --release --locked --features tauri/custom-protocol)

# Albero di installazione, relativo al prefisso.
BIN="$WORK/target/release/markdown-reader"
HELP="$STAGE$PREFIX/lib/Markdown Reader/help"
mkdir -p "$STAGE$PREFIX/bin" "$HELP/Other/Help/Images" "$STAGE$PREFIX/share/applications" \
  "$STAGE$PREFIX/share/licenses/markdown-reader"
cp "$BIN" "$STAGE$PREFIX/bin/"
cp packaging/portableapps/help_*.html "$HELP/"
cp packaging/portableapps/Other/Help/Images/*.png "$HELP/Other/Help/Images/"
cp LICENSE "$STAGE$PREFIX/share/licenses/markdown-reader/"
for icon in 32x32:32x32 128x128:128x128 128x128@2x:256x256@2; do
  dir="$STAGE$PREFIX/share/icons/hicolor/${icon#*:}/apps"
  mkdir -p "$dir"; cp "src-tauri/icons/${icon%:*}.png" "$dir/markdown-reader.png"
done
cat > "$STAGE$PREFIX/share/applications/markdown-reader.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Markdown Reader
Comment=Markdown Reader
Exec=markdown-reader %F
Icon=markdown-reader
StartupWMClass=markdown-reader
Categories=Office;
Terminal=false
MimeType=text/markdown;
EOF
find "$STAGE" -type d -exec chmod 755 {} +
find "$STAGE" -type f -exec chmod 644 {} +
chmod 755 "$STAGE$PREFIX/bin/markdown-reader"

FILES="$WORK/files"
(cd "$STAGE$PREFIX" && find . -type f | sed 's|^\./||' | sort) > "$FILES"
lower=$(echo "$OS" | tr '[:upper:]' '[:lower:]')
tag="$lower$REL"
(cd "$STAGE" && tar -czf "$DIST/markdown-reader-$VERSION-$tag-x86_64.tar.gz" usr)
echo "$DESC" > "$WORK/descr"

case "$OS" in
  FreeBSD)
    dep() { pkg query '  "%n": {origin: "%o", version: "%v"}' "$1"; }
    cat > "$WORK/manifest" <<EOF
name: markdown-reader
version: "$VERSION"
origin: local/markdown-reader
comment: "Desktop Markdown reader"
desc: "$DESC"
maintainer: "michele.b26"
www: "https://tauri.app"
prefix: $PREFIX
licenselogic: single
licenses: [MIT]
deps: {
$(dep webkit2-gtk_41),
$(dep gtk3)
}
EOF
    pkg create -M "$WORK/manifest" -p "$FILES" -r "$STAGE" -o "$WORK"
    out="$DIST/markdown-reader-$VERSION-$tag-x86_64.pkg"
    cp "$WORK"/markdown-reader-"$VERSION".pkg "$out"
    pkg add "$out" ;;
  OpenBSD)
    dep() {
      path=$(pkg_info -f "$1" | sed -n 's/^@comment pkgpath=\([^ ]*\).*/\1/p' | head -1)
      full=$(pkg_info -e "$1-*" | sed 's/^inst://' | head -1)
      echo "$path:$1-*:$full"
    }
    out="$DIST/markdown-reader-$VERSION-$tag-x86_64.tgz"
    pkg_create -A amd64 -d "$WORK/descr" -D COMMENT="desktop Markdown reader" -D FULLPKGPATH=local/markdown-reader \
      -D MAINTAINER=michele.b26 -p "$PREFIX" -B "$STAGE" -f "$FILES" \
      -P "$(dep webkitgtk41)" -P "$(dep gtk+3)" "$WORK/markdown-reader-$VERSION.tgz"
    cp "$WORK/markdown-reader-$VERSION.tgz" "$out"
    pkg_add -D unsigned "$WORK/markdown-reader-$VERSION.tgz" ;;
  NetBSD)
    webkit=$(pkg_info -e webkit-gtk41); gtk=$(pkg_info -e gtk3+)
    printf 'MACHINE_ARCH=x86_64\nOPSYS=NetBSD\nOS_VERSION=%s\nPKGTOOLS_VERSION=%s\n' \
      "$REL" "$(pkg_info -V)" > "$WORK/build-info"
    out="$DIST/markdown-reader-$VERSION-$tag-x86_64.tgz"
    pkg_create -B "$WORK/build-info" -c "-Desktop Markdown reader" -d "$WORK/descr" -f "$FILES" \
      -I "$PREFIX" -p "$STAGE$PREFIX" -P "webkit-gtk41>=${webkit##*-} gtk3+>=${gtk##*-}" \
      "$WORK/markdown-reader-$VERSION.tgz"
    cp "$WORK/markdown-reader-$VERSION.tgz" "$out"
    pkg_add "$WORK/markdown-reader-$VERSION.tgz" ;;
esac

# Prova: librerie risolte e app ancora in esecuzione dopo 20 secondi.
missing=$(ldd "$PREFIX/bin/markdown-reader" 2>&1 | grep -i "not found" || true)
[ -z "$missing" ] || { echo "LIBRERIE MANCANTI: $missing"; exit 1; }
XVFB=$(command -v Xvfb || ls /usr/X11R6/bin/Xvfb /usr/X11R7/bin/Xvfb 2>/dev/null | head -1)
mkdir -p /tmp/fb
"$XVFB" :99 -screen 0 1280x800x24 -fbdir /tmp/fb >/tmp/xvfb.log 2>&1 &
xpid=$!
sleep 3
DISPLAY=:99 "$PREFIX/bin/markdown-reader" >/tmp/run.log 2>&1 &
apid=$!
sleep 20
# La schermata (XWD) serve a controllare che l'interfaccia sia davvero disegnata.
cp /tmp/fb/Xvfb_screen0 "$WORK/screen.xwd"
if kill -0 "$apid" 2>/dev/null && pgrep -f WebKitWebProcess >/dev/null; then
  echo "OK: $OS $REL, installato e avviato (processo WebKit attivo)"
  kill "$apid" "$xpid"
else
  echo "AVVIO FALLITO"; cat /tmp/run.log; kill "$xpid"; exit 1
fi
ls -l "$DIST"
