@echo off
title Set the Brain Explorer look
cd /d C:\dev\GitHub\brain-explorer
echo Starting the private look page (it runs only on this computer)...
rem Start the little local server with no window, unless it is already running.
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing http://127.0.0.1:4781/admin/index.html -TimeoutSec 2 | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -WindowStyle Hidden -FilePath 'node' -ArgumentList 'scripts\admin-server.mjs' -WorkingDirectory 'C:\dev\GitHub\brain-explorer'"
  timeout /t 6 /nobreak >nul
)
start chrome "http://127.0.0.1:4781/admin/index.html#open"
echo.
echo Opened in Chrome. The look panel is open on the right.
echo   - Try colours and fonts: the page changes as you go, nothing is kept yet.
echo   - Press Publish (step 4, Expo) to keep the look. It is saved into look.css in the project.
echo   - Close the panel without Publish to put the saved look back.
echo.
echo After Publish, the public page picks the look up at the next build and deploy.
echo To stop the look page: double-click stop-set-look.cmd (same folder). It also stops by itself after 2 idle hours.
echo You can close this window.
timeout /t 15 >nul
