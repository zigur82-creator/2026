# AutoSelling 諛깆뿏???쒕퉬???쒖옉 ?ㅽ겕由쏀듃

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "AutoSelling 諛깆뿏???쒕퉬???쒖옉" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# Python ?ㅼ튂 ?뺤씤
try {
    $pythonVersion = python --version 2>&1
    Write-Host "Python 踰꾩쟾: $pythonVersion" -ForegroundColor Green
} catch {
    Write-Host "?ㅻ쪟: Python???ㅼ튂?섏뼱 ?덉? ?딆뒿?덈떎!" -ForegroundColor Red
    Write-Host "Python 3.11 ?댁긽???ㅼ튂?댁＜?몄슂: https://www.python.org/downloads/" -ForegroundColor Yellow
    exit 1
}

# ?꾨줈?앺듃 猷⑦듃 ?붾젆?좊━濡??대룞
$scriptPath = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptPath

# Python 媛?곹솚寃??뺤씤 諛??앹꽦
if (-not (Test-Path "venv")) {
    Write-Host "`n媛?곹솚寃??앹꽦 以?.." -ForegroundColor Yellow
    python -m venv venv
    if ($LASTEXITCODE -ne 0) {
        Write-Host "?ㅻ쪟: 媛?곹솚寃??앹꽦???ㅽ뙣?덉뒿?덈떎." -ForegroundColor Red
        exit 1
    }
}

# 媛?곹솚寃??쒖꽦???ㅽ겕由쏀듃 寃쎈줈
$activateScript = Join-Path $scriptPath "venv\Scripts\Activate.ps1"

# 媛??쒕퉬???붾젆?좊━ 寃쎈줈
$services = @(
    @{Name="API Gateway"; Path="backend\services\api_gateway"; Port=8000; Env=@{"PRODUCT_SERVICE_URL"="http://localhost:8001"; "CRAWLING_SERVICE_URL"="http://localhost:8002"; "MARKETPLACE_SERVICE_URL"="http://localhost:8003"}},
    @{Name="Product Service"; Path="backend\services\product_service"; Port=8001; Env=@{"DATABASE_URL"="mssql+pyodbc://mkapi:akvmfzh1!@@211.233.51.65/mkapi_godohosting_com?driver=ODBC+Driver+17+for+SQL+Server&TrustServerCertificate=yes"; "CRAWLING_SERVICE_URL"="http://localhost:8002"}},
    @{Name="Crawling Service"; Path="backend\services\crawling_service"; Port=8002; Env=@{"PRODUCT_SERVICE_URL"="http://localhost:8001"}},
    @{Name="Marketplace Service"; Path="backend\services\marketplace_service"; Port=8003; Env=@{}}
)

# 怨듯넻 ?섏〈???ㅼ튂
Write-Host "`n怨듯넻 ?섏〈???ㅼ튂 以?.." -ForegroundColor Yellow
& "$activateScript"
pip install --quiet --upgrade pip
pip install --quiet fastapi uvicorn[standard] httpx pydantic

# 媛??쒕퉬?ㅻ퀎 ?섏〈???ㅼ튂
Write-Host "`n?쒕퉬?ㅻ퀎 ?섏〈???ㅼ튂 以?.." -ForegroundColor Yellow
foreach ($service in $services) {
    $servicePath = Join-Path $scriptPath $service.Path
    $requirementsPath = Join-Path $servicePath "requirements.txt"
    
    if (Test-Path $requirementsPath) {
        Write-Host "  - $($service.Name) ?섏〈???ㅼ튂 以?.." -ForegroundColor Gray
        pip install --quiet -r $requirementsPath
    }
}

Write-Host "`n?쒕퉬???쒖옉 以?..`n" -ForegroundColor Green

foreach ($service in $services) {
    Write-Host "[$($service.Name)] ?쒖옉 以?.. (?ы듃: $($service.Port))" -ForegroundColor Cyan
    
    $servicePath = Join-Path $scriptPath $service.Path
    $mainPyPath = Join-Path $servicePath "main.py"
    
    if (-not (Test-Path $mainPyPath)) {
        Write-Host "  寃쎄퀬: $mainPyPath ?뚯씪??李얠쓣 ???놁뒿?덈떎." -ForegroundColor Yellow
        continue
    }
    
    # ?섍꼍 蹂??臾몄옄???앹꽦
    $envVars = ""
    foreach ($key in $service.Env.Keys) {
        $value = $service.Env[$key]
        $envVars += "`$env:$key='$value'; "
    }
    
    # ??PowerShell 李쎌뿉???쒕퉬???ㅽ뻾
    $command = @"
cd '$servicePath'; 
$envVars
`$env:PYTHONPATH='$scriptPath'; 
& '$activateScript'; 
python main.py
"@
    
    Start-Process powershell -ArgumentList @(
        "-NoExit",
        "-Command",
        $command
    ) -WindowStyle Normal
    
    Start-Sleep -Seconds 2
}

Write-Host "`n========================================" -ForegroundColor Green
Write-Host "紐⑤뱺 ?쒕퉬?ㅺ? ?쒖옉?섏뿀?듬땲??" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host "`n?쒕퉬???묒냽 二쇱냼:" -ForegroundColor Yellow
Write-Host "  - API Gateway: http://localhost:8000" -ForegroundColor White
Write-Host "  - Product Service: http://localhost:8001" -ForegroundColor White
Write-Host "  - Crawling Service: http://localhost:8002" -ForegroundColor White
Write-Host "  - Marketplace Service: http://localhost:8003" -ForegroundColor White
Write-Host "`n媛??쒕퉬?ㅻ뒗 蹂꾨룄??PowerShell 李쎌뿉???ㅽ뻾?⑸땲??" -ForegroundColor Yellow
Write-Host "?쒕퉬?ㅻ? 醫낅즺?섎젮硫?媛?李쎌쓣 ?レ쑝?몄슂.`n" -ForegroundColor Yellow

