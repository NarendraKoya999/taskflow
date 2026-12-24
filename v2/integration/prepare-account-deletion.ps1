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
  # Canonical versions already exist; do not generate duplicates, rewrite history,
  # or use a copy with different SQL. Normalize Windows checkout line endings.
  $expected = @{
    "20261223000100_create_workspace.sql" = "abcf2ad5987e8e7c2ecbc162b2f24851fcb967d8ae4d6ba9b03741ac48e52ee2"
    "20261223152534_account_deletion.sql" = "9bf274e627b849c6ea35ce1d91ae05630a90aa13dd3744a93e22277b3d186350"
    "20261224104718_restrict_service_role.sql" = "833845d734a34dd8e81cdb27b1f28c2a747d6d06831993e41bf760578b02f376"
  }
  $migrations = @(Get-ChildItem '.\supabase\migrations' -File -Filter '*.sql')
  if ($migrations.Count -ne $expected.Count) { throw 'Unexpected canonical migration inventory.' }
  foreach ($file in $migrations) {
    if (-not $expected.ContainsKey($file.Name)) { throw 'Unexpected migration filename.' }
    $sql = (Get-Content $file.FullName -Raw).Replace("`r`n", "`n")
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
      $hash = [BitConverter]::ToString($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($sql))).Replace("-", "").ToLowerInvariant()
    } finally { $sha.Dispose() }
    if ($hash -cne $expected[$file.Name]) { throw 'Canonical migration mismatch. Stop for review.' }
  }
  # CLI 3.8.0 uses a local default; confirm the exact target before any write.
  $version = & supabase --version
  if ($LASTEXITCODE -ne 0 -or -not ($version -match '^3\.8\.0$')) { throw 'Expected pinned CLI 3.8.0.' }
  if (Get-ChildItem Env: | Where-Object { $_.Name -match '^SUPABASE_(REMOTE|DB_URL|PROJECT_REF|LINKED)(_|$)' }) { throw 'Unexpected Supabase target override.' }
  $inventory = & supabase migration list
  if ($LASTEXITCODE -ne 0 -or -not ($inventory -match '^Target: local stack \(127\.0\.0\.1:16422\)\s*$')) { throw 'Local migration target not confirmed; stop for review.' }
  & supabase migration up
  if ($LASTEXITCODE -ne 0) { throw 'Local migration failed. Do not reset or alter hosted data.' }
  $applied = & supabase migration list
  if ($LASTEXITCODE -ne 0 -or -not ($applied -match '^Target: local stack \(127\.0\.0\.1:16422\)\s*$')) { throw 'Local migration history could not be verified.' }
  foreach ($name in $expected.Keys) {
    $versionId = $name.Substring(0,14)
    if (-not ($applied -match ('^\s*`?' + $versionId + '`?\s*\|\s*`?' + $versionId + '`?\s*\|'))) { throw 'Canonical local migration not confirmed.' }
  }
  $applied | Write-Output
  Write-Host 'LOCAL CANONICAL V2 SCHEMA READY. No hosted changes.'
} finally { Pop-Location }
