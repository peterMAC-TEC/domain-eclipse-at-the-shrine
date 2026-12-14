# Adds your OpenRouter key for the boss tactician without showing it on screen or in chat.
# 1) saves it to .env.local (git-ignored) for local play
# 2) optionally adds it to Vercel (Production) so the live site can use it
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

$secure = Read-Host 'Paste your OpenRouter API key (input hidden), then press Enter' -AsSecureString
$key = [System.Net.NetworkCredential]::new('', $secure).Password.Trim()
if (-not $key) { Write-Host 'No key entered. Nothing changed.' -ForegroundColor Yellow; exit 1 }

# replace any old line, keep everything else in .env.local
$lines = @()
if (Test-Path .env.local) { $lines = Get-Content .env.local | Where-Object { $_ -notmatch '^OPENROUTER_API_KEY=' } }
$lines += "OPENROUTER_API_KEY=$key"
Set-Content -Path .env.local -Value $lines -Encoding ascii
Write-Host 'Saved to .env.local (local play).' -ForegroundColor Green

$answer = Read-Host 'Also add it to Vercel for the live site? (y/n)'
if ($answer -match '^[yY]') {
  Write-Host 'Adding to Vercel (Production). If asked, log in and pick the existing domain-eclipse-at-the-shrine project.'
  $key | npx vercel env add OPENROUTER_API_KEY production
  if ($LASTEXITCODE -eq 0) { Write-Host 'Added to Vercel. Tell Claude "done" so it redeploys and tests.' -ForegroundColor Green }
  else { Write-Host 'Vercel step did not finish. You can add it in the Vercel dashboard: Settings > Environment Variables.' -ForegroundColor Yellow }
}
Remove-Variable key, secure
