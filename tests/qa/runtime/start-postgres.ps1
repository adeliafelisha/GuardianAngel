$ErrorActionPreference = 'Stop'
$qaBin = 'C:\Program Files\PostgreSQL\18\bin'
if (-not (Test-Path -LiteralPath "$qaBin\initdb.exe")) { throw 'PostgreSQL 18 binaries not installed' }
$qaRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('temantumbuh-qa-' + [guid]::NewGuid().ToString('N'))
$qaData = Join-Path $qaRoot 'data'
New-Item -ItemType Directory -Path $qaRoot | Out-Null
& "$qaBin\initdb.exe" -D $qaData -U qa --auth=trust --no-locale --encoding=UTF8
if ($LASTEXITCODE -ne 0) { throw 'QA initdb failed' }
$qaLog = Join-Path $qaRoot 'postgres.log'
& "$qaBin\pg_ctl.exe" -D $qaData -l $qaLog -o '-h 127.0.0.1 -p 55439' -w start
if ($LASTEXITCODE -ne 0) { throw 'QA PostgreSQL start failed (port 55439 must be free)' }
& "$qaBin\createdb.exe" -h 127.0.0.1 -p 55439 -U qa qa_temantumbuh
if ($LASTEXITCODE -ne 0) { throw 'QA database creation failed' }
New-Item -ItemType Directory -Force -Path 'test-results/qa' | Out-Null
@{ dataDirectory=$qaData; log=$qaLog; databaseUrl='postgresql://qa@127.0.0.1:55439/qa_temantumbuh' } | ConvertTo-Json | Set-Content -LiteralPath 'test-results/qa/runtime.json'
Write-Output 'QA PostgreSQL ready on 127.0.0.1:55439; manifest test-results/qa/runtime.json'
