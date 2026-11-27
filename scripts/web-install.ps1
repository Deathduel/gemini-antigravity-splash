param(
    [string]$Version = "latest",
    [switch]$NoAutoStart
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$repo = "Deathduel/gemini-antigravity-splash"
$dest = "$env:USERPROFILE\.gemini\config\plugins\antigravity-splash"
$tmpRoot = Join-Path $env:TEMP ("agy-splash-install-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
$zipFile = Join-Path $tmpRoot "release.zip"
New-Item -ItemType Directory -Force -Path $tmpRoot | Out-Null

try {
    Write-Host "=== Gemini Antigravity Cyber Splash 在线安装器 ===" -ForegroundColor Cyan

    $headers = @{ "User-Agent" = "Antigravity-Cyber-Splash-Installer" }
    $apiUrl = if ($Version -eq "latest") {
        "https://api.github.com/repos/$repo/releases/latest"
    } else {
        "https://api.github.com/repos/$repo/releases/tags/$Version"
    }

    Write-Host "[1/4] 获取发布版本信息 ($Version)..."
    $rel = Invoke-RestMethod -Uri $apiUrl -Headers $headers
    $asset = $rel.assets | Where-Object { $_.name -like "*-win-x64.zip" } | Select-Object -First 1
    if (-not $asset) { throw "未在 Release $($rel.tag_name) 中找到 win-x64.zip 附件" }

    Write-Host "[2/4] 正在下载 $($asset.name) ($([math]::Round($asset.size / 1MB, 2)) MB)..."
    Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $zipFile -UseBasicParsing

    Write-Host "[3/4] 正在安装插件到 $dest ..."
    Get-Process -Name "agy-splash-launcher" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 300

    $extractDir = Join-Path $tmpRoot "pkg"
    Expand-Archive -Path $zipFile -DestinationPath $extractDir -Force
    New-Item -ItemType Directory -Force -Path $dest | Out-Null
    Copy-Item "$extractDir\*" $dest -Recurse -Force -Exclude "install.ps1","uninstall.ps1"

    $exe = Join-Path $dest "launcher\bin\agy-splash-launcher.exe"
    $dataDir = "$env:USERPROFILE\.gemini\antigravity\plugin_data\antigravity-splash"
    New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

    if (-not $NoAutoStart) {
        Set-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run" -Name "AntigravityCyberSplash" -Value "`"$exe`" --daemon"
    }

    Write-Host "[4/4] 启动系统托盘守护进程..."
    Start-Process -FilePath $exe -ArgumentList "--data-dir","`"$dataDir`"" -WorkingDirectory (Split-Path -Parent $exe)

    Write-Host ""
    Write-Host "安装完成！($($rel.tag_name))" -ForegroundColor Green
    Write-Host "  - 右下角系统托盘已出现 ⚡ 图标（已开启开机自启）"
    Write-Host "  - 打开 Antigravity -> 左侧边栏点击 'Cyber Splash' 即可自定义动画与 AI 神经语音"
    Write-Host "  - 随时可右键托盘 ⚡ 或在面板点击「彻底卸载插件」实现零残留卸载"
}
finally {
    Remove-Item $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue
}
