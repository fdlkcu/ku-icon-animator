@echo off
title Ku Icon Animator - JANGAN tutup jendela ini selama app dipakai
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\server.ps1"
pause
