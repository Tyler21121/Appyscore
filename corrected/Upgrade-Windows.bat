@echo off
cd /d "%~dp0"
echo This upgrade runs separately and never overwrites Phase 1.
echo Keep your original Phase 1 folder and ZIP. Close its server window first.
pause
call Start-Windows.bat
