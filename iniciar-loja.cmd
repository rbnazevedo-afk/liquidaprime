@echo off
title Loja LiquidaPrime
cd /d "%~dp0"
set "NODE=node"
where node >nul 2>nul || set "NODE=%ProgramFiles%\nodejs\node.exe"
start "" /min cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3000"
"%NODE%" --env-file-if-exists=.env src/server.js
echo.
echo A loja parou. Feche esta janela ou veja a mensagem acima.
pause >nul
