@echo off
chcp 65001 >nul
echo ========================================
echo AutoSelling 프론트엔드 시작
echo ========================================
echo.

REM Node.js 설치 확인
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo 오류: Node.js가 설치되어 있지 않습니다!
    echo Node.js 18 이상을 설치해주세요: https://nodejs.org/
    pause
    exit /b 1
)

REM Node.js 버전 확인
echo Node.js 버전:
node --version
echo.

REM 프론트엔드 디렉토리로 이동
cd /d "%~dp0frontend"
if not exist "package.json" (
    echo 오류: frontend 디렉토리를 찾을 수 없습니다!
    pause
    exit /b 1
)

REM node_modules 확인 및 설치
if not exist "node_modules" (
    echo 의존성 설치 중...
    call npm install
    if %ERRORLEVEL% NEQ 0 (
        echo 오류: 의존성 설치에 실패했습니다.
        pause
        exit /b 1
    )
    echo.
)

REM 개발 서버 시작
echo 프론트엔드 서버 시작 중...
echo.
echo 서버 주소: http://localhost:5173
echo.
echo 서비스를 종료하려면 Ctrl+C를 누르세요.
echo.

call npm run dev

pause
