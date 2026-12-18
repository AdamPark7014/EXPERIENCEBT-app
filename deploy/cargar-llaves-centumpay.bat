@echo off
rem Doble clic: sube la cuenta CentumPay como secreto del servidor (ExperienceBT, Black Ticket y cualquier servicio).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0cargar-llaves-centumpay.ps1"
