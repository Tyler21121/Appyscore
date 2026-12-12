@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (echo Install Python 3 from python.org and enable the launcher. & pause & exit /b 1)
start "ApplyScore" cmd /k py -m http.server 8000 --bind 127.0.0.1 --directory public
 timeout /t 2 >nul
start "" http://127.0.0.1:8000/
