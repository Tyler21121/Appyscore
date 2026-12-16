@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (echo Install Node.js 24 from nodejs.org and reopen this file. & pause & exit /b 1)
start "ApplyScore preview" cmd /k node preview.mjs
timeout /t 2 >nul
start "" http://127.0.0.1:8000/
