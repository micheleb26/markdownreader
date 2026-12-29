# Ospita le macchine virtuali QEMU con cui si compilano e si provano i pacchetti BSD.
# Richiede /dev/kvm (vedi docs/PACKAGING.md).
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      qemu-system-x86 qemu-utils python3 python3-pexpect openssh-client \
      genisoimage xz-utils gzip curl ca-certificates imagemagick \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /vm
