param([switch]$Browser, [switch]$Email, [switch]$EmailBrowser, [switch]$Expiry, [switch]$SessionBrowser, [switch]$PrivacyExport, [switch]$AccountDeletion, [switch]$BackupRestore, [switch]$Accessibility, [switch]$TokenHash, [switch]$DeletionLedger, [switch]$LedgerEndpoint)
if (([int]($Browser.IsPresent) + [int]($Email.IsPresent) + [int]($EmailBrowser.IsPresent) + [int]($Expiry.IsPresent) + [int]($SessionBrowser.IsPresent) + [int]($PrivacyExport.IsPresent) + [int]($AccountDeletion.IsPresent) + [int]($BackupRestore.IsPresent) + [int]($Accessibility.IsPresent) + [int]($TokenHash.IsPresent) + [int]($DeletionLedger.IsPresent) + [int]($LedgerEndpoint.IsPresent)) -gt 1) { throw 'Select only one integration gate.' }
# Windows PowerShell helper: reads only the disposable local CLI status, runs the gate.
# Never source or print env output. No automatic start, reset, link, migration or deployment.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$v2 = Join-Path $root 'v2'
if (-not (Get-Command supabase -ErrorAction SilentlyContinue)) { throw 'Install the official Supabase CLI and start the disposable local stack first.' }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Install/start Docker Desktop first.' }
$names = @('TASKFLOW_V2_TEST_URL','TASKFLOW_V2_LOCAL_PUBLIC_KEY','TASKFLOW_V2_LOCAL_ADMIN_KEY','TASKFLOW_V2_TEST_CONFIRM')
$old = @{}
foreach ($name in $names) { $old[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
Push-Location $v2
try {
  $local = @{}
  $lines = & supabase status -o env
  if ($LASTEXITCODE -ne 0) { throw 'Local status unavailable; no test run.' }
  foreach ($line in $lines) {
    if ($line -match '^\s*(API_URL|ANON_KEY|SERVICE_ROLE_KEY|PUBLISHABLE_KEY|SECRET_KEY)\s*=\s*"?([^"\r\n]+)"?\s*$') {
      $local[$Matches[1]] = $Matches[2].Trim()
    }
  }
  if ($local['API_URL'] -cne 'http://127.0.0.1:16421') { throw 'Unexpected API URL; no test run.' }
  $public = if ($local['PUBLISHABLE_KEY']) { $local['PUBLISHABLE_KEY'] } else { $local['ANON_KEY'] }
  $admin = if ($local['SECRET_KEY']) { $local['SECRET_KEY'] } else { $local['SERVICE_ROLE_KEY'] }
  if (-not $public -or -not $admin) { throw 'Expected local key fields unavailable; no test run.' }
  $env:TASKFLOW_V2_TEST_URL = $local['API_URL']
  $env:TASKFLOW_V2_LOCAL_PUBLIC_KEY = $public
  $env:TASKFLOW_V2_LOCAL_ADMIN_KEY = $admin
  $env:TASKFLOW_V2_TEST_CONFIRM = 'I_CONFIRM_DISPOSABLE_V2_ONLY'
  Set-Location $root
  if ($LedgerEndpoint) {
    & node v2/integration/account-deletion.mjs --run-disposable --with-ledger
  } elseif ($DeletionLedger) {
    & node v2/integration/backup-restore.mjs --run-disposable --with-ledger
  } elseif ($TokenHash) {
    & node v2/integration/token-hash.mjs --run-disposable
  } elseif ($Accessibility) {
    & node v2/integration/accessibility.mjs --run-disposable
  } elseif ($BackupRestore) {
    & node v2/integration/backup-restore.mjs --run-disposable
  } elseif ($AccountDeletion) {
    & node v2/integration/account-deletion.mjs --run-disposable
  } elseif ($PrivacyExport) {
    & node v2/integration/privacy-export.mjs --run-disposable
  } elseif ($SessionBrowser) {
    & node v2/integration/session-browser.mjs --run-disposable
  } elseif ($Expiry) {
    & node v2/integration/expiry.mjs --run-disposable
  } elseif ($EmailBrowser) {
    & node v2/integration/email-browser.mjs --run-disposable
  } elseif ($Email) {
    & node v2/integration/mail.mjs --run-disposable
  } elseif ($Browser) {
    & node v2/integration/browser.mjs --run-disposable
  } else {
    & node v2/integration/run.mjs --run-disposable
  }
  if ($LASTEXITCODE -ne 0) { throw 'Integration gate not passed; review only the disposable local stack.' }
} finally {
  foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name,$old[$name],'Process') }
  Pop-Location
}
