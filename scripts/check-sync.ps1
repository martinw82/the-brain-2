# Check if main is ahead of working-branch
# Run this at the start of every session

Write-Host "=== Git Sync Check ===" -ForegroundColor Cyan

# Fetch latest from origin
git fetch origin

# Check if main is ahead
$commitsAhead = git log --oneline working-branch..origin/main

if ($commitsAhead) {
    Write-Host "`n⚠️  MAIN IS AHEAD of your working-branch!" -ForegroundColor Yellow
    Write-Host "You need to sync before working.`n" -ForegroundColor Yellow
    Write-Host "Run these commands:" -ForegroundColor White
    Write-Host "  git checkout main" -ForegroundColor Green
    Write-Host "  git pull origin main" -ForegroundColor Green
    Write-Host "  git checkout working-branch" -ForegroundColor Green
    Write-Host "  git merge main`n" -ForegroundColor Green
    
    Write-Host "Commits you're behind:" -ForegroundColor Gray
    $commitsAhead | ForEach-Object { Write-Host "  $_" -ForegroundColor Gray }
} else {
    Write-Host "`n✅ You're in sync with main!" -ForegroundColor Green
    Write-Host "Ready to work on working-branch.`n" -ForegroundColor Green
}

Write-Host "Current branch: " -NoNewline
Write-Host (git branch --show-current) -ForegroundColor Cyan
