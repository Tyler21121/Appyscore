@echo off
cd /d "%~dp0"
call npm test
set result=%errorlevel%
pause
exit /b %result%
