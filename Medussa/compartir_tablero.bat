@echo off
title Generar Link Publico - Medussa
echo ====================================================
echo   GENERADOR DE URL PUBLICA (Vercel)
echo ====================================================
echo.
echo Este script subira los archivos actuales (HTML/JS/CSS)
echo a una URL publica gratuita que podras compartir.
echo.
echo NOTA: La primera vez se te pedira iniciar sesion.
echo.
pause
echo.
echo Desplegando en Vercel...
npx vercel --prod --yes
echo.
if %errorlevel% equ 0 (
    echo [OK] Despliegue exitoso. Copia la URL de arriba para compartir.
) else (
    echo [ERROR] Hubo un problema con el despliegue.
    echo Asegurate de tener conexion a internet y haber iniciado sesion.
)
echo.
pause
