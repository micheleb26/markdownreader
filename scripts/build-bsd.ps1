# Crea i pacchetti FreeBSD, OpenBSD e NetBSD (x86_64) in macchine virtuali dentro Docker.
# Output in out/bsd/dist/. Richiede /dev/kvm (vedi docs/PACKAGING.md).
#   powershell -File scripts/build-bsd.ps1
#   powershell -File scripts/build-bsd.ps1 -System openbsd -LoadKvm
param(
  [ValidateSet("freebsd14", "freebsd15", "openbsd", "netbsd")]
  [string[]]$System = @("freebsd14", "freebsd15", "openbsd", "netbsd"),
  # Carica il modulo kvm_intel/kvm_amd nella VM di Docker (container privilegiato; vale fino al riavvio di Docker).
  [switch]$LoadKvm
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$out = "$root/out/bsd"
New-Item -ItemType Directory -Force "$out/dist" | Out-Null

function Invoke-Docker {
  docker @args
  if ($LASTEXITCODE -ne 0) { throw "docker fallito: $args" }
}

if ($LoadKvm) {
  Invoke-Docker run --rm --privileged -v /lib/modules:/lib/modules:ro alpine sh -c "modprobe kvm_intel || modprobe kvm_amd"
}
Invoke-Docker build -t mdreader-bsd -f "$root/docker/bsd.Dockerfile" "$root/docker"

# Il frontend è identico su tutte le piattaforme: si compila una volta sola.
Invoke-Docker run --rm -v "${root}:/src:ro" -v "${out}:/out" node:22-bookworm-slim sh -c `
  "mkdir /app && cd /src && tar --exclude=./node_modules --exclude=./src-tauri --exclude=./out --exclude=./dist --exclude=./.git -cf - . | tar -C /app -xf - && cd /app && npm ci --no-audit --no-fund && npm run build && rm -rf /out/frontend && cp -r dist /out/frontend"

$failed = @()
foreach ($s in $System) {
  # Il tetto di memoria include la cache del disco della VM: senza, la VM di Docker cresce fino al suo massimo.
  docker run --rm --name "mdreader-bsd-$s" --memory 7g --memory-swap 7g --device /dev/kvm -v "${root}:/src:ro" -v "${out}:/out" -v mdreader-bsd:/vm mdreader-bsd `
    python3 -u /src/docker/bsd-vm.py $s
  if ($LASTEXITCODE -ne 0) { $failed += $s }
}
Get-ChildItem "$out/dist" | Format-Table Name, @{n = "MiB"; e = { [math]::Round($_.Length / 1MB, 1) } }
if ($failed) { throw "non riusciti: $($failed -join ', ')" }
