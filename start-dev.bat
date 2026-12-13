@echo off
title VCab Local Dev Launcher
cd /d "%~dp0"

echo ========================================================
echo           STARTING VCAB LOCAL ENVIRONMENT
echo ========================================================
echo.

echo [1/3] Starting PostgreSQL Database (Docker)...
docker compose up -d
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Docker failed to start.
    echo Please make sure Docker Desktop is running and try again.
    echo.
    pause
    exit /b %errorlevel%
)
echo [OK] Database is ready.
echo.

echo [2/3] Starting Server NestJS (Port 4000)...
start "VCab Server (NestJS)" cmd /k "pnpm dev:server"

echo [3/3] Starting Client React Vite (Port 5173)...
start "VCab Client (Vite)" cmd /k "pnpm dev:client"

echo.
echo Opening browser at http://localhost:5173 in 3 seconds...
ping 127.0.0.1 -n 4 > nul
start http://localhost:5173

echo.
echo ========================================================
echo [OK] VCab Local is running!
echo To stop everything cleanly, run stop-dev.bat or shortcut.
echo ========================================================
ping 127.0.0.1 -n 3 > nul