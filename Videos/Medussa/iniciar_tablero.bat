@echo off
title Lanzador Medussa Dashboard
echo Iniciando servidor local para Medussa...
echo.

:: Intentar con Python
python --version >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Detectado Python. Iniciando servidor Medussa Avanzado...
    start http://localhost:5173
    python server.py
    goto end
)

:: Intentar con Node.js (npx)
npx --version >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Detectado Node.js. Iniciando servidor en puerto 8080...
    start http://localhost:8080
    npx http-server -p 8080
    goto end
)

echo [ERROR] No se encontro Python ni Node.js instalado.
echo Por favor, instala Python o usa la extension 'Live Server' de VS Code.
pause

:end
