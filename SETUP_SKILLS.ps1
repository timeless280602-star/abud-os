[CmdletBinding()]
param(
 [switch]$Documents,
 [switch]$WakeWord,
 [switch]$LocalVoice,
 [string]$RuntimePath = (Join-Path $env:APPDATA 'ABUD OS\skill-runtime')
)
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'skill-runtime'
if (!(Test-Path (Join-Path $source 'package-lock.json'))) { throw 'Jalankan script dari folder source ABUD setelah patch diterapkan.' }
$node = (Get-Command node.exe -ErrorAction Stop).Source
$npm = (Get-Command npm.cmd -ErrorAction Stop).Source
$nodeVersion = & $node --version
if ($LASTEXITCODE -ne 0) { throw 'Gagal membaca versi Node.js.' }
$major = ([version]($nodeVersion.Trim() -replace '^v', '')).Major
if ($major -lt 20) { throw 'Node.js 20 atau lebih baru diperlukan.' }
New-Item -ItemType Directory -Force -Path $RuntimePath | Out-Null
Copy-Item (Join-Path $source 'package.json') $RuntimePath -Force
Copy-Item (Join-Path $source 'package-lock.json') $RuntimePath -Force
& $npm ci --prefix $RuntimePath --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'Instalasi runtime Node gagal. Periksa koneksi lalu jalankan ulang.' }
if ($Documents -or $WakeWord -or $LocalVoice) {
 $venv = Join-Path $RuntimePath 'python'
 $python = Join-Path $venv 'Scripts\python.exe'
 if (!(Test-Path $python)) {
  & py.exe -3.11 -m venv $venv
  if ($LASTEXITCODE -ne 0) { throw 'Pasang Python 3.11 64-bit beserta Python Launcher, lalu ulangi.' }
 }
 if ($LocalVoice) {
  & $python -m pip install "faster-whisper>=1.1,<2"
  if ($LASTEXITCODE -ne 0) { throw "Instalasi Faster Whisper gagal." }
 }
 if ($Documents) {
  & $python -m pip install -r (Join-Path $PSScriptRoot 'python\requirements-documents.txt')
  if ($LASTEXITCODE -ne 0) { throw 'Instalasi skill dokumen gagal.' }
 }
 if ($WakeWord) {
  & $python -m pip install -r (Join-Path $PSScriptRoot 'python\requirements-wake.txt')
  if ($LASTEXITCODE -ne 0) { throw 'Instalasi wake word gagal.' }
  & $python (Join-Path $PSScriptRoot 'python\setup-wake.py') (Join-Path $RuntimePath 'models')
  if ($LASTEXITCODE -ne 0) { throw 'Unduhan model wake word gagal. Ulangi saat koneksi tersedia.' }
 }
}
Write-Host "Runtime skill siap di: $RuntimePath"
Write-Host 'Buka ABUD > Pengaturan > Skill & Model Lokal. Tambahkan folder kerja, simpan, lalu tes koneksi.'
Write-Host 'Chrome harus terpasang. Jan, Upscayl, Buzz, Meetily serta modelnya dipasang terpisah; lihat panduan.'

