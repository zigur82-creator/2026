@echo off
chcp 65001 >nul
echo ========================================
echo AutoSelling 백엔드 서비스 시작
echo ========================================
echo.

REM PowerShell 스크립트 실행
powershell.exe -ExecutionPolicy Bypass -File "%~dp0START_BACKEND.ps1"

pause







