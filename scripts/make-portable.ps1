# Assembla la struttura PortableApps.com e uno zip pulito.
# Directory di riferimento: radice del repository. Prerequisito: `npx tauri build --no-bundle` (o `--bundles nsis`).
#   powershell -File scripts/make-portable.ps1
# Un'eventuale cartella Data\ gia' presente viene conservata e non finisce nello zip.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$exe  = "$root\src-tauri\target\release\markdown-reader.exe"
if (-not (Test-Path $exe)) { throw "Compila prima l'app: npx tauri build --no-bundle" }
$version = (Get-Content "$root\src-tauri\tauri.conf.json" -Raw | ConvertFrom-Json).version
$win = "$root\out\windows"
$out = "$win\MarkdownReaderPortable"

# Il pacchetto si assembla in una cartella nuova: lo zip non contiene mai dati dell'utente.
$stage = "$win\_stage"
$pkg = "$stage\MarkdownReaderPortable"
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory $pkg | Out-Null
Copy-Item "$root\packaging\portableapps\*" $pkg -Recurse
New-Item -ItemType Directory "$pkg\App\MarkdownReader", "$pkg\Data", "$pkg\Other\Source" | Out-Null
Copy-Item $exe "$pkg\App\MarkdownReader\"
Copy-Item "$root\LICENSE" "$pkg\App\MarkdownReader\LICENSE.txt"
Copy-Item "$root\src-tauri\icons\icon.ico" "$pkg\App\AppInfo\appicon.ico"
Copy-Item "$root\src-tauri\icons\32x32.png" "$pkg\App\AppInfo\appicon_32.png"
Copy-Item "$root\src-tauri\icons\128x128.png" "$pkg\App\AppInfo\appicon_128.png"
"Sorgenti: repository del progetto (licenza MIT)." | Set-Content "$pkg\Other\Source\LEGGIMI.txt"

# Strumenti PortableApps.com (facoltativi): launcher e installer .paf.exe.
function Invoke-PaTool($name, $exeName) {
  $tool = "$env:LOCALAPPDATA\$name\$exeName"
  if (-not (Test-Path $tool)) { Write-Warning "$name non trovato: passaggio saltato"; return $false }
  $p = Start-Process $tool -ArgumentList "`"$pkg`"" -PassThru
  if (-not $p.WaitForExit(180000)) { throw "$name non ha terminato: controlla la sua finestra" }
  return $true
}
if (Invoke-PaTool "PortableApps.comLauncher" "PortableApps.comLauncherGenerator.exe") {
  if (-not (Test-Path "$pkg\MarkdownReaderPortable.exe")) { throw "Launcher non generato: vedi il log dello strumento" }
}

# Aggiorna la cartella di lavoro lasciando intatta Data\.
New-Item -ItemType Directory $out -Force | Out-Null
Get-ChildItem $out -Force | Where-Object Name -ne "Data" | Remove-Item -Recurse -Force
Get-ChildItem $pkg -Force | Where-Object Name -ne "Data" | Copy-Item -Destination $out -Recurse
New-Item -ItemType Directory "$out\Data" -Force | Out-Null

Compress-Archive $pkg "$win\MarkdownReaderPortable-$version.zip" -Force
if (Test-Path "$pkg\MarkdownReaderPortable.exe") {
  if (Invoke-PaTool "PortableApps.comInstaller" "PortableApps.comInstaller.exe") {
    $paf = Get-ChildItem $stage -Filter *.paf.exe
    if (-not $paf) { throw "Pacchetto .paf.exe non creato: vedi il log dello strumento" }
    Move-Item $paf.FullName $win -Force
    Write-Host "Creato: $($paf.Name)"
  }
}
Remove-Item $stage -Recurse -Force
Write-Host "Creato: $out e MarkdownReaderPortable-$version.zip"
