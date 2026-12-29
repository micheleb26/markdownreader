<#
.SYNOPSIS
  Crea un archivio 7z a compressione ultra del progetto, senza gli artefatti rigenerabili.
.DESCRIPTION
  Esclude node_modules/, dist/, coverage/, src-tauri/target/, src-tauri/gen/ e out/.
  Richiede 7-Zip (7z.exe nel PATH o in "Program Files\7-Zip").
  Directory di riferimento: qualsiasi (lo script risale da solo alla radice del repository).
.PARAMETER Output
  Percorso dell'archivio. Predefinito: <cartella superiore al progetto>\md-reader-AAAAMMGG-HHMM.7z
.EXAMPLE
  powershell -File scripts/make-archive.ps1
  powershell -File scripts/make-archive.ps1 -Output D:\backup\md-reader.7z
#>
param([string]$Output)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$name = Split-Path -Leaf $root

# Ricerca di 7z.exe
$sevenZip = (Get-Command 7z.exe -ErrorAction SilentlyContinue).Source
if (-not $sevenZip) {
    $sevenZip = @("$env:ProgramFiles\7-Zip\7z.exe", "${env:ProgramFiles(x86)}\7-Zip\7z.exe") |
        Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $sevenZip) { throw "7-Zip non trovato: installarlo (https://www.7-zip.org) o aggiungere 7z.exe al PATH." }

if (-not $Output) {
    $Output = Join-Path (Split-Path -Parent $root) ("{0}-{1}.7z" -f $name, (Get-Date -Format "yyyyMMdd-HHmm"))
}
$Output = [IO.Path]::GetFullPath($Output)
if (Test-Path $Output) { Remove-Item $Output -Force }   # 7z aggiornerebbe invece di ricreare
New-Item -ItemType Directory -Force (Split-Path -Parent $Output) | Out-Null

# Percorsi esclusi, relativi alla radice del progetto (senza -r: valgono solo a quel livello).
$exclude = @("node_modules", "dist", "coverage", "src-tauri\target", "src-tauri\gen", "out")
$excludeArgs = $exclude | ForEach-Object { "-x!$_" }

# Se l'archivio è creato dentro il progetto, non deve includere se stesso.
$rel = $Output.Substring($root.Length).TrimStart('\')
if ($Output.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { $excludeArgs += "-x!$rel" }

Push-Location $root
try {
    # -t7z -mx=9: LZMA2 ultra; -md=64m -mfb=64 -ms=on: dizionario ampio e archivio solid per la massima compressione.
    & $sevenZip a -t7z -mx=9 -md=64m -mfb=64 -ms=on -mmt=on @excludeArgs $Output "." | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "7-Zip ha restituito il codice $LASTEXITCODE" }
} finally { Pop-Location }

$size = (Get-Item $Output).Length
Write-Host ("Creato: {0} ({1:N0} KB)" -f $Output, ($size / 1KB))
