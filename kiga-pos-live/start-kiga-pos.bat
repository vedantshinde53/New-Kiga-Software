@echo off
title Kiga Ice-cream POS Server
cd /d "%~dp0"

if not exist "node_modules\express" (
  echo Installing dependencies...
  call npm install --include=dev
)

if not exist "dist\index.html" (
  echo Building UI...
  call npm run build
)

echo Starting Kiga Ice-cream POS at http://localhost:3001
start http://localhost:3001
call npm start
pause
