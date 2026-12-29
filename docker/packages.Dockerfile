# Ambiente per i pacchetti Linux. Base Ubuntu 22.04 (glibc 2.35): lo stesso binario
# gira sulle distribuzioni più recenti che offrono WebKitGTK 4.1.
# ARG ARCH=amd64 compila nativamente; ARCH=arm64 cross-compila da un host x86_64.
FROM rust:1-bookworm AS rust
FROM node:22-bookworm-slim AS node

FROM ubuntu:22.04
ARG ARCH=amd64
ENV DEBIAN_FRONTEND=noninteractive \
    RUSTUP_HOME=/usr/local/rustup CARGO_HOME=/usr/local/cargo \
    PATH=/usr/local/cargo/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

COPY --from=rust /usr/local/rustup /usr/local/rustup
COPY --from=rust /usr/local/cargo /usr/local/cargo
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

RUN set -eux; \
    if [ "$ARCH" = arm64 ]; then \
      dpkg --add-architecture arm64; \
      sed -i 's/^deb http/deb [arch=amd64] http/' /etc/apt/sources.list; \
      for s in jammy jammy-updates jammy-security; do \
        echo "deb [arch=arm64] http://ports.ubuntu.com/ubuntu-ports $s main universe" >> /etc/apt/sources.list; \
      done; \
      rustup target add aarch64-unknown-linux-gnu; \
      cross="crossbuild-essential-arm64"; \
    else \
      cross=""; \
    fi; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
      ca-certificates curl pkg-config build-essential file $cross \
      libwebkit2gtk-4.1-dev:$ARCH libgtk-3-dev:$ARCH libsoup-3.0-dev:$ARCH \
      libjavascriptcoregtk-4.1-dev:$ARCH libssl-dev:$ARCH libxdo-dev:$ARCH librsvg2-dev:$ARCH; \
    rm -rf /var/lib/apt/lists/*

WORKDIR /work
