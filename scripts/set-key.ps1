# Saves an API key into .env.local (gitignored) without showing it on screen or in history.
# Usage: & .\scripts\set-key.ps1 OPENROUTER_API_KEY
param([Parameter(Mandatory)][string]$Name)
$envFile = Join-Path (Split-Path $PSScriptRoot -Parent) '.env.local'
$secure = Read-Host "Paste your $Name (hidden), then press Enter" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
if (-not $key) { Write-Host 'No key entered. Nothing saved.'; return }
$pattern = '^\s*' + [regex]::Escape($Name) + '\s*='
$lines = @()
if (Test-Path $envFile) { $lines = @(Get-Content $envFile | Where-Object { $_ -notmatch $pattern }) }
$lines += "$Name=$key"
Set-Content -Path $envFile -Value $lines -Encoding utf8
$key = $null
Write-Host "Saved $Name to .env.local. It stays on this PC and is not committed to git."
