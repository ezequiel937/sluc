@echo off
title FilaC — Sistema de Gerenciamento de Filas
echo.
echo  ╔══════════════════════════════════════╗
echo  ║   FilaC — Iniciando servidor...      ║
echo  ╚══════════════════════════════════════╝
echo.

if not exist ".env" (
    echo  [!] Arquivo .env nao encontrado.
    echo  [!] Execute primeiro: node install.js
    echo.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo  Instalando dependencias...
    npm install
    echo.
)

echo  Servidor rodando em http://localhost:3000
echo  Pressione Ctrl+C para encerrar.
echo.
node server.js
pause
