@echo off
cd /d "%~dp0"
if not exist tests\d1.mjs (
 echo Copy the patch into a clean preview repository first.
 pause
 exit /b 1
)
node --test "tests/*.test.mjs" operations/phase28/verify.test.mjs
if errorlevel 1 goto failed
node tests/preview-smoke.mjs
if errorlevel 1 goto failed
echo Node and HTTP checks passed. Browser and hosted checks are separate.
pause
exit /b 0
:failed
echo Tests failed. Do not deploy.
pause
exit /b 1
