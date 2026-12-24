param([switch]$SessionBrowser)
# Opt-in elapsed-time test. Temporarily shortens only the already-running disposable
# project's local Auth TTLs, preserves config bytes and Docker volumes, and restores.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$v2 = Join-Path $root 'v2'
$config = Join-Path $v2 'supabase/config.toml'
$backup = "$config.taskflow-expiry-backup"
if (Test-Path $backup) { throw 'Expiry backup already exists. Restore it before another run.' }
if (-not (Get-Command supabase -ErrorAction SilentlyContinue)) { throw 'Supabase CLI wrapper is unavailable.' }
$old = [IO.File]::ReadAllText($config)
if ($old -notmatch '(?m)^project_id\s*=\s*"taskflow-v2-disposable"\s*$' -or $old -match '(?m)^\s*(jwt_expiry|otp_expiry)\s*=') { throw 'Unexpected local config or existing TTL override; no change made.' }
if ([regex]::Matches($old,'(?m)^\[auth\]\s*\r?$').Count -ne 1 -or [regex]::Matches($old,'(?m)^\[auth\.email\]\s*\r?$').Count -ne 1) { throw 'Expected exact Auth config sections.' }
Push-Location $root
try {
  & node --input-type=module -e "import {verifyMailDocker} from './v2/integration/mail-guard.mjs'; try { verifyMailDocker(); } catch { process.exit(1); }"
  if ($LASTEXITCODE -ne 0) { throw 'Running disposable local stack not confirmed; no config change.' }
  $new = [regex]::Replace($old,'(?m)^(\[auth\])\r?$','$1' + "`r`n" + 'jwt_expiry = 180')
  $new = [regex]::Replace($new,'(?m)^(\[auth\.email\])\r?$','$1' + "`r`n" + 'otp_expiry = 90')
  if ($new -notmatch '(?m)^jwt_expiry = 180\r?$' -or $new -notmatch '(?m)^otp_expiry = 90\r?$') { throw 'Temporary TTL config not created.' }
  [IO.File]::Copy($config,$backup,$false)
  $restart = $false
  try {
    [IO.File]::WriteAllText($config,$new,([System.Text.UTF8Encoding]::new($false)))
    Set-Location $v2
    & supabase config validate
    if ($LASTEXITCODE -ne 0) { throw 'Temporary config invalid.' }
    $restart = $true
    & supabase stop
    if ($LASTEXITCODE -ne 0) { throw 'Disposable stack stop failed.' }
    & supabase start | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Disposable stack start failed.' }
    Set-Location $root
    if ($SessionBrowser) {
      & (Join-Path $PSScriptRoot 'run-local.ps1') -SessionBrowser
    } else {
      & (Join-Path $PSScriptRoot 'run-local.ps1') -Expiry
    }
  } finally {
    [IO.File]::Copy($backup,$config,$true)
    if ($restart) {
      Set-Location $v2
      & supabase stop
      if ($LASTEXITCODE -ne 0) { throw 'Normal config restored, but local stop failed. Backup retained.' }
      & supabase start | Out-Null
      if ($LASTEXITCODE -ne 0) { throw 'Normal config restored, but local restart failed. Backup retained.' }
    }
    Remove-Item -LiteralPath $backup
    Write-Host 'Original local configuration restored; no reset or hosted change.'
  }
} finally { Pop-Location }
