#!/bin/sh
# Eseguito DENTRO il container di una distribuzione (x86_64): installa il pacchetto con il
# gestore nativo (risolvendo le dipendenze), controlla le librerie e avvia l'app su un
# display virtuale per qualche secondo. Uso: packages-test.sh deb|fedora|el10|suse|arch|void
set -eu
cd /out/dist
case "$1" in
  deb)
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    apt-get install -y -qq --no-install-recommends ./markdown-reader_*_"$(dpkg --print-architecture)".deb xvfb xauth >/dev/null ;;
  fedora)
    dnf install -y -q ./markdown-reader-*.x86_64.rpm xorg-x11-server-Xvfb xorg-x11-xauth which >/dev/null ;;
  el10)
    dnf install -y -q epel-release >/dev/null
    dnf install -y -q ./markdown-reader-*.x86_64.rpm >/dev/null
    dnf install -y -q xorg-x11-server-Xvfb xorg-x11-xauth which >/dev/null 2>&1 || true ;;
  suse)
    zypper -q -n --gpg-auto-import-keys ref >/dev/null
    zypper -q -n --no-gpg-checks install ./markdown-reader-*.x86_64.rpm xvfb-run xauth >/dev/null ;;
  arch)
    pacman -Syu --noconfirm --needed -q xorg-server-xvfb xorg-xauth >/dev/null
    pacman -U --noconfirm ./markdown-reader-*-x86_64.pkg.tar.zst >/dev/null ;;
  void)
    xbps-install -Syu xbps >/dev/null 2>&1 || true
    mkdir -p /tmp/repo && cp ./*.x86_64.xbps /tmp/repo/ && xbps-rindex -a /tmp/repo/*.xbps >/dev/null
    xbps-install -Sy --repository=/tmp/repo markdown-reader >/dev/null
    xbps-install -y xvfb-run xauth >/dev/null ;;
esac

# Equivale a ldd, che non tutte le immagini includono.
libs=$(LD_TRACE_LOADED_OBJECTS=1 /usr/bin/markdown-reader)
missing=$(echo "$libs" | grep "not found" || true)
[ -z "$missing" ] || { echo "LIBRERIE MANCANTI: $missing"; exit 1; }
test -f "/usr/lib/Markdown Reader/help/help_it-IT.html" || { echo "GUIDA MANCANTE"; exit 1; }

if command -v xvfb-run >/dev/null; then
  # L'app deve restare aperta fino al timeout (codice 124); uscire prima è un errore.
  set +e
  WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 timeout 15 xvfb-run -a /usr/bin/markdown-reader >/tmp/run.log 2>&1
  code=$?
  set -e
  [ "$code" = 124 ] || { echo "AVVIO FALLITO (codice $code)"; cat /tmp/run.log; exit 1; }
  echo "OK: installato e avviato"
else
  echo "OK: installato, librerie risolte (avvio non provato)"
fi
