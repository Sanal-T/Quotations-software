@echo off
cd /d "D:\Quotation System\server"

:: 1. Check if server is already running on port 7500
netstat -ano | findstr :7500 >nul
if %errorlevel% equ 0 (
    exit /b 0
)

:: 2. Try PM2 resurrect
call "%USERPROFILE%\AppData\Roaming\npm\pm2.cmd" resurrect
timeout /t 2 /nobreak >nul
netstat -ano | findstr :7500 >nul
if %errorlevel% equ 0 (
    exit /b 0
)

:: 3. Self-healing fallback loop
:loop
node server.js
timeout /t 2 /nobreak >nul
goto loop
