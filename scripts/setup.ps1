Write-Host "SAXI OS setup"

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    Write-Error "Node.js is required (https://nodejs.org). Install it and re-run this script."
    exit 1
}

$docker = Get-Command docker -ErrorAction SilentlyContinue
if (-not $docker) {
    Write-Error "Docker Desktop is required (https://www.docker.com/products/docker-desktop). Install it and re-run this script."
    exit 1
}

Write-Host "Installing dependencies..."
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Error "npm install failed."
    exit 1
}

Write-Host "Building shared packages..."
npm run build --workspaces --if-present
if ($LASTEXITCODE -ne 0) {
    Write-Error "Build failed."
    exit 1
}

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example - fill in real credentials before starting services."
} else {
    Write-Host ".env already exists, leaving it untouched."
}

Write-Host ""
Write-Host "Setup complete. Next steps:"
Write-Host "  1. Fill in real values in .env"
Write-Host "  2. Run tests:            npm test --workspaces --if-present"
Write-Host "  3. Start the stack:      docker compose -f infra/docker-compose.yml --env-file .env up -d"
Write-Host "     (this is a deliberate step you take when you're ready - it is not run automatically)"
