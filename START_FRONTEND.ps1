# AutoSelling ?꾨줎?몄뿏???쒖옉 ?ㅽ겕由쏀듃

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "AutoSelling ?꾨줎?몄뿏???쒖옉" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# Node.js ?ㅼ튂 ?뺤씤
try {
    $nodeVersion = node --version 2>&1
    Write-Host "Node.js 踰꾩쟾: $nodeVersion" -ForegroundColor Green
} catch {
    Write-Host "?ㅻ쪟: Node.js媛 ?ㅼ튂?섏뼱 ?덉? ?딆뒿?덈떎!" -ForegroundColor Red
    Write-Host "Node.js 18 ?댁긽???ㅼ튂?댁＜?몄슂: https://nodejs.org/" -ForegroundColor Yellow
    exit 1
}

# ?꾨줈?앺듃 猷⑦듃 ?붾젆?좊━濡??대룞
$scriptPath = Split-Path -Parent $MyInvocation.MyCommand.Path
$frontendPath = Join-Path $scriptPath "frontend"

if (-not (Test-Path $frontendPath)) {
    Write-Host "?ㅻ쪟: frontend ?붾젆?좊━瑜?李얠쓣 ???놁뒿?덈떎!" -ForegroundColor Red
    exit 1
}

Set-Location $frontendPath

# node_modules ?뺤씤 諛??ㅼ튂
if (-not (Test-Path "node_modules")) {
    Write-Host "`n?섏〈???ㅼ튂 以?.." -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "?ㅻ쪟: ?섏〈???ㅼ튂???ㅽ뙣?덉뒿?덈떎." -ForegroundColor Red
        exit 1
    }
}

Write-Host "`n?꾨줎?몄뿏???쒕쾭 ?쒖옉 以?..`n" -ForegroundColor Green
Write-Host "?쒕쾭 二쇱냼: http://localhost:5173" -ForegroundColor Yellow
Write-Host "?쒕퉬?ㅻ? 醫낅즺?섎젮硫?Ctrl+C瑜??꾨Ⅴ?몄슂.`n" -ForegroundColor Yellow

npm run dev







