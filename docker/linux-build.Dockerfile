# Ambiente di compilazione Linux (x86_64 o ARM64, a seconda dell'host Docker).
# Solo compilazione: nessun pacchetto di distribuzione (vedi docs/PACKAGING.md).
FROM rust:1-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl pkg-config build-essential file \
      libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev libjavascriptcoregtk-4.1-dev \
      libssl-dev libxdo-dev librsvg2-dev \
 && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
 && apt-get install -y --no-install-recommends nodejs \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /work
