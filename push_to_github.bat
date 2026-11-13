@echo off
chcp 65001 >nul
echo ===================================================
echo   SmartSchedule - Upload Code to GitHub Script
echo ===================================================
echo.

set /p REPO_URL="Enter your GitHub Repository URL (e.g. https://github.com/username/repo.git): "

if "%REPO_URL%"=="" (
    echo Error: Repository URL cannot be empty.
    pause
    exit /b 1
)

echo.
echo [1/5] Checking Git setup...
if exist .git (
    REM Check if .git is a file (submodule pointer)
    findstr /C:"gitdir:" .git >nul 2>&1
    if not errorlevel 1 (
        echo Converting submodule pointer to standalone Git repository...
        del /f /q .git
        git init -b main
    )
) else (
    echo Initializing new Git repository...
    git init -b main
)

echo [2/5] Adding files to staging...
git add .

echo [3/5] Committing changes...
git commit -m "feat: Complete SmartSchedule Automated Timetable Scheduler (Phases 1-6)"

echo [4/5] Setting up remote origin...
git remote remove origin 2>nul
git remote add origin %REPO_URL%
git branch -M main

echo [5/5] Pushing to GitHub...
git push -u origin main

echo.
if %ERRORLEVEL% EQU 0 (
    echo ===================================================
    echo   SUCCESS: Code uploaded to GitHub successfully!
    echo ===================================================
) else (
    echo ===================================================
    echo   NOTE: If push was rejected, you may need to:
    echo   1. Check your GitHub authentication / token.
    echo   2. Run 'git push -u origin main --force' if repo had initial README.
    echo ===================================================
)
pause
