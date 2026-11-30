@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js topilmadi. https://nodejs.org dan "LTS" versiyani o'rnating va qayta oching. & start https://nodejs.org & pause & exit /b)
if not exist node_modules (echo Kutubxonalar o'rnatilmoqda... & call npm install --omit=dev)
node --no-warnings scripts/local.js
pause
