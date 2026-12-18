@echo off
rem Doble clic: carga las llaves de CentumPay cifradas en ExperienceBT y Black Ticket.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0cargar-llaves-centumpay.ps1"
