param([switch]$Build)
$ErrorActionPreference = 'Stop'
$env:DATABASE_URL='postgresql://qa@127.0.0.1:55439/qa_temantumbuh'
$env:DIRECT_URL=$env:DATABASE_URL
$env:BETTER_AUTH_URL='http://127.0.0.1:3100'
$env:NEXT_PUBLIC_APP_URL=$env:BETTER_AUTH_URL
$env:BETTER_AUTH_SECRET='qa-local-only-secret-at-least-32-characters'
$env:ENCRYPTION_KEY=('a' * 64)
$env:SMTP_HOST='127.0.0.1';$env:SMTP_PORT='2526';$env:SMTP_SECURE='false'
$env:SMTP_USER='qa';$env:SMTP_PASS='qa';$env:SMTP_FROM='qa@example.invalid'
$env:API_KEY='qa-local-fixture';$env:BASE_URL='http://127.0.0.1:3181/v1';$env:LLM_MODEL='qa-fixture'
$env:GOOGLE_CLIENT_ID='qa-no-live-google';$env:GOOGLE_CLIENT_SECRET='qa-no-live-google'
$env:MIDTRANS_SERVER_KEY='qa-local-no-provider';$env:MIDTRANS_CLIENT_KEY='qa-local-no-provider';$env:MIDTRANS_IS_PRODUCTION='false'
$env:VERCEL='';$env:VERCEL_URL='';$env:VERCEL_PROJECT_PRODUCTION_URL=''
if ($Build) { & node_modules/.bin/next.cmd build }
else { & node_modules/.bin/next.cmd dev --hostname 127.0.0.1 --port 3100 }
