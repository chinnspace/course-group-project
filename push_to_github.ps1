# PowerShell Script to Push Code to GitHub
[CmdletBinding()]
param (
    [Parameter(Mandatory=$false)]
    [string]$RepoUrl
)

Write-Host "===================================================" -ForegroundColor Cyan
Write-Host "   SmartSchedule - Upload Code to GitHub" -ForegroundColor Cyan
Write-Host "===================================================" -ForegroundColor Cyan
Write-Host ""

if (-not $RepoUrl) {
    $RepoUrl = Read-Host "Enter your GitHub Repository URL (e.g. https://github.com/username/repo.git)"
}

if (-not $RepoUrl) {
    Write-Host "Error: Repository URL cannot be empty." -ForegroundColor Red
    exit 1
}

# Check if .git is a file (submodule pointer from parent repository)
if (Test-Path .git -PathType Leaf) {
    $gitContent = Get-Content .git -Raw
    if ($gitContent -match "gitdir:") {
        Write-Host "Detected git submodule pointer file. Converting to standalone repository..." -ForegroundColor Yellow
        Remove-Item -Force .git
        git init -b main
    }
} elseif (-not (Test-Path .git)) {
    Write-Host "Initializing Git repository..." -ForegroundColor Green
    git init -b main
}

Write-Host "`n[1/4] Staging files (respecting .gitignore)..." -ForegroundColor Green
git add .

Write-Host "[2/4] Committing files..." -ForegroundColor Green
git commit -m "feat: Complete SmartSchedule Automated Timetable Scheduler (Phases 1-6)"

Write-Host "[3/4] Configuring remote origin ($RepoUrl)..." -ForegroundColor Green
try { git remote remove origin 2>$null } catch {}
git remote add origin $RepoUrl
git branch -M main

Write-Host "[4/4] Pushing to GitHub..." -ForegroundColor Green
git push -u origin main

if ($LASTEXITCODE -eq 0) {
    Write-Host "`n===================================================" -ForegroundColor Green
    Write-Host "   SUCCESS: Code uploaded to GitHub successfully!" -ForegroundColor Green
    Write-Host "===================================================" -ForegroundColor Green
} else {
    Write-Host "`nNotice: If the repository already has commits on GitHub, run:" -ForegroundColor Yellow
    Write-Host "  git push -u origin main --force" -ForegroundColor White
}
