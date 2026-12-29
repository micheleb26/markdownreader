# Compila (senza pacchettizzare) la versione Linux in un container Docker.
# Directory di riferimento: la radice del repository.
#   powershell -File scripts/build-linux-docker.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
docker build -t mdreader-linux-build -f "$root/docker/linux-build.Dockerfile" "$root/docker"
New-Item -ItemType Directory -Force "$root/out" | Out-Null
# Volumi nominati: cache di cargo e directory di lavoro persistono fra le esecuzioni.
docker run --rm `
  -v "${root}:/src" `
  -v mdreader-cargo-registry:/usr/local/cargo/registry `
  -v mdreader-linux-work:/work `
  mdreader-linux-build bash /src/docker/linux-build.sh
