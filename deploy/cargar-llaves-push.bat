@echo off
rem Doble clic: sube las llaves de los avisos push (Firebase y Apple) al servidor y a GitHub, sin mostrarlas.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0cargar-llaves-push.ps1"
