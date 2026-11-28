$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Pasang Node.js 24 LTS x64 terlebih dahulu.' }
if ([int]((& node -p 'process.versions.node.split(".")[0]')) -lt 22) { throw 'Gunakan Node.js 24 LTS x64.' }
& npm.cmd ci
if ($LASTEXITCODE -ne 0) { throw 'npm ci gagal.' }
& npm.cmd test
if ($LASTEXITCODE -ne 0) { throw 'Tes gagal.' }
& npm.cmd run dist:win
if ($LASTEXITCODE -ne 0) { throw 'Build gagal. Periksa koneksi unduhan Electron/electron-builder.' }
Write-Host 'Selesai. Installer dan portable ada di folder release. Build ini belum ditandatangani.'
Get-ChildItem release -Filter '*.exe' | Get-FileHash -Algorithm SHA256
