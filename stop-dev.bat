@echo off
title VCab Local Dev Stopper
cd /d "%~dp0"

echo ========================================================
echo           STOPPING VCAB LOCAL ENVIRONMENT
echo ========================================================
echo.

echo [1/3] Stopping PostgreSQL Docker container...
docker compose down

echo [2/3] Closing Server and Client terminal windows...
taskkill /fi "WINDOWTITLE eq VCab Server (NestJS)*" /t /f > nul 2>&1
taskkill /fi "WINDOWTITLE eq VCab Client (Vite)*" /t /f > nul 2>&1

echo [3/3] Freeing ports 4000 and 5173 if any lingering processes...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :4000 ^| findstr LISTENING') do taskkill /f /pid %%a > nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5173 ^| findstr LISTENING') do taskkill /f /pid %%a > nul 2>&1

echo.
echo ========================================================
echo [OK] VCab Local stopped and ports released successfully!
echo ========================================================
ping 127.0.0.1 -n 2 > nul