@echo off
rem SPDX-License-Identifier: LicenseRef-MITNC-1.1
rem Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js fehlt. Bitte Version 24 oder neuer von https://nodejs.org installieren.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Erster Start: Scallion wird eingerichtet, das dauert einen Moment.
  call npm ci
  if errorlevel 1 (
    echo Das Einrichten hat nicht geklappt.
    pause
    exit /b 1
  )
)
echo Scallion oeffnet sich im Browser. Zum Beenden dieses Fenster schliessen.
call npm run dev -- --host 127.0.0.1 --port 5180 --strictPort --open
if errorlevel 1 echo Laeuft Scallion schon? Dann http://127.0.0.1:5180 im Browser oeffnen.
pause
