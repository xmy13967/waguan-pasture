@echo off
setlocal
if exist "%~dp0runtime\electron.exe" (
  start "" "%~dp0runtime\electron.exe" "%~dp0." %*
  exit /b
)
if exist "%~dp0node_modules\electron\dist\electron.exe" (
  start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0." %*
  exit /b
)
echo Please extract the full game folder before opening this launcher.
pause
