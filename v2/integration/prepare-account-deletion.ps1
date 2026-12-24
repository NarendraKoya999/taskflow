# Explicit local-only schema checkpoint. Never resets, links, pushes or deploys.
$ErrorActionPreference = 'Stop'
$v2 = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (-not (Get-Command supabase -ErrorAction SilentlyContinue)) { throw 'Define the pinned local Supabase CLI function first.' }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Docker is unavailable.' }
Push-Location $v2
try {
  if ((Get-Content '.\supabase\config.toml' -Raw) -notmatch '(?m)^project_id\s*=\s*"taskflow-v2-disposable"\s*$') { throw 'Unexpected project ID.' }
  $context = & docker context inspect --format '{{.Endpoints.docker.Host}}'
  if ($LASTEXITCODE -ne 0 -or $context -notmatch '^(npipe://|unix://)') { throw 'Expected local Docker context.' }
  if ($env:DOCKER_HOST -and $env:DOCKER_HOST -notmatch '^(npipe://|unix://)') { throw 'Unexpected Docker host.' }
  $running = & docker inspect --format '{{.State.Running}}' supabase_db_taskflow-v2-disposable
  if ($LASTEXITCODE -ne 0 -or $running -cne 'true') { throw 'Expected disposable database missing.' }
  $port = & docker port supabase_db_taskflow-v2-disposable 5432/tcp
  if ($LASTEXITCODE -ne 0 -or -not ($port -match ':16422$')) { throw 'Expected disposable database port missing.' }
  $lines = & supabase status -o env
  if ($LASTEXITCODE -ne 0 -or -not ($lines -match '^\s*API_URL\s*=\s*"?http://127\.0\.0\.1:16421"?\s*$')) { throw 'Unexpected local API URL.' }
  $lines = $null
  $schema = '.\supabase\schema-checkpoints\account-deletion.sql'
  $base = '20261223000100_create_workspace.sql'
  $migrations = @(Get-ChildItem '.\supabase\migrations' -File -Filter '*.sql')
  $unexpected = @($migrations | Where-Object { $_.Name -ne $base -and $_.Name -notmatch '^\d{14}_account_deletion\.sql$' })
  if ($unexpected.Count -gt 0 -or -not (Test-Path (Join-Path '.\supabase\migrations' $base))) { throw 'Unexpected local migration inventory. Do not proceed.' }
  $existing = @($migrations | Where-Object { $_.Name -match '^\d{14}_account_deletion\.sql$' })
  if ($existing.Count -gt 1) { throw 'Multiple deletion migrations found.' }
  if ($existing.Count -eq 0) {
    & supabase migration new account_deletion
    if ($LASTEXITCODE -ne 0) { throw 'CLI migration creation failed.' }
    $existing = @(Get-ChildItem '.\supabase\migrations' -File -Filter '*_account_deletion.sql')
    if ($existing.Count -ne 1 -or $existing[0].Name -notmatch '^\d{14}_account_deletion\.sql$' -or $existing[0].Length -ne 0) { throw 'Unexpected generated migration.' }
    if ([string]::CompareOrdinal($existing[0].Name,$base) -le 0) { throw 'Migration timestamp must be newer than base.' }
    Copy-Item $schema $existing[0].FullName
  }
  if ((Get-FileHash $schema).Hash -cne (Get-FileHash $existing[0].FullName).Hash) { throw 'Existing deletion migration differs; inspect before proceeding.' }
  # CLI 3.8.0 uses a local default; confirm the exact target before any write.
  $version = & supabase --version
  if ($LASTEXITCODE -ne 0 -or -not ($version -match '^3\.8\.0$')) { throw 'Expected pinned CLI 3.8.0.' }
  if (Get-ChildItem Env: | Where-Object { $_.Name -match '^SUPABASE_(REMOTE|DB_URL|PROJECT_REF|LINKED)(_|$)' }) { throw 'Unexpected Supabase target override.' }
  $inventory = & supabase migration list
  if ($LASTEXITCODE -ne 0 -or -not ($inventory -match '^Target: local stack \(127\.0\.0\.1:16422\)\s*$')) { throw 'Local migration target not confirmed; stop for review.' }
  & supabase migration up
  if ($LASTEXITCODE -ne 0) { throw 'Local migration failed. Do not reset or alter hosted data.' }
  & supabase migration list
  if ($LASTEXITCODE -ne 0) { throw 'Local migration history could not be verified.' }
  Write-Host 'LOCAL ACCOUNT DELETION SCHEMA CHECKPOINT READY. No hosted changes.'
} finally { Pop-Location }
