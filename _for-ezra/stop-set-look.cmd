@echo off
title Stop the Brain Explorer look page
cd /d C:\dev\GitHub\brain-explorer
if not exist tmp\admin-server.pid (
  echo The look page is not running.
  timeout /t 5 >nul
  exit /b 0
)
set /p PID=<tmp\admin-server.pid
taskkill /PID %PID% /F >nul 2>&1
del tmp\admin-server.pid >nul 2>&1
echo The look page is stopped.
timeout /t 5 >nul
