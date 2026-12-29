# Crea binari e pacchetti Linux con Docker (output in out/packages/dist/).
#   powershell -File scripts/build-packages.ps1                 # amd64 e arm64, con prove
#   powershell -File scripts/build-packages.ps1 -Arch amd64 -SkipTests
param(
  [ValidateSet("amd64", "arm64")][string[]]$Arch = @("amd64", "arm64"),
  [switch]$SkipTests
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content "$root/src-tauri/tauri.conf.json" -Raw | ConvertFrom-Json).version
$out = "$root/out/packages"
New-Item -ItemType Directory -Force "$out/dist" | Out-Null

function Invoke-Docker {
  docker @args
  if ($LASTEXITCODE -ne 0) { throw "docker fallito: $args" }
}
$mounts = @("-v", "${root}:/src:ro", "-v", "${out}:/out")

foreach ($a in $Arch) {
  Invoke-Docker build -t "mdreader-pkg-$a" --build-arg "ARCH=$a" -f "$root/docker/packages.Dockerfile" "$root/docker"
  Invoke-Docker run --rm @mounts -v mdreader-cargo-registry:/usr/local/cargo/registry -v "mdreader-pkg-${a}:/work" `
    "mdreader-pkg-$a" bash /src/docker/packages-build.sh $a
  # Solo a compilazione riuscita si sostituiscono i pacchetti di questa architettura.
  $names = if ($a -eq "amd64") { "amd64|x86_64" } else { "arm64|aarch64" }
  Get-ChildItem "$out/dist" -File | Where-Object Name -Match $names | Remove-Item
  Invoke-Docker run --rm @mounts --entrypoint sh goreleaser/nfpm /src/docker/packages-make.sh $a $version
  Invoke-Docker run --rm @mounts ghcr.io/void-linux/void-glibc-full sh /src/docker/packages-xbps.sh $a $version
}

if (-not $SkipTests -and $Arch -contains "amd64") {
  $targets = [ordered]@{
    "ubuntu:22.04" = "deb"; "debian:trixie-slim" = "deb"; "fedora:43" = "fedora"; "almalinux:10" = "el10"
    "opensuse/tumbleweed" = "suse"; "archlinux" = "arch"; "ghcr.io/void-linux/void-glibc-full" = "void"
  }
  $failed = @()
  foreach ($image in $targets.Keys) {
    Write-Host "== prova su $image"
    docker run --rm @mounts $image sh /src/docker/packages-test.sh $targets[$image]
    if ($LASTEXITCODE -ne 0) { $failed += $image }
  }
  if ($failed) { throw "prove fallite su: $($failed -join ', ')" }
}
Get-ChildItem "$out/dist" | Format-Table Name, @{n = "MiB"; e = { [math]::Round($_.Length / 1MB, 1) } }
