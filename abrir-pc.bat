@echo off
title Vertice Arcade
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo No se encontro Node.js en tu computadora.
  echo Descarga e instala la version 22 LTS gratis desde https://nodejs.org
  echo Luego vuelve a hacer doble clic en este archivo.
  echo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Instalando dependencias por unica vez. Esperar un momento...
  call npm install
  if errorlevel 1 (
    echo Error al instalar dependencias.
    pause
    exit /b 1
  )
)

echo.
echo Iniciando Vertice Arcade en http://localhost:3000 ...
echo Para cerrar el servidor, cierra esta ventana.
echo.
start "" http://localhost:3000
call npm run dev
pause
