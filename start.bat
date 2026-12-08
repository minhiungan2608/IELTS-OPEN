@echo off
chcp 65001 >nul
cd /d "%~dp0"
where npm >nul 2>nul || (echo Chưa có Node.js. Cài bản LTS tại nodejs.org rồi mở lại file này. & pause & exit /b 1)
if not exist node_modules call npm install || (pause & exit /b 1)
call npm start || pause
