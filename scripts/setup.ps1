param(
    [switch]$SkipPluginInstall,
    [switch]$EnableAutoStart
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$vendor = Join-Path $root "launcher\vendor"
New-Item -ItemType Directory -Force -Path $vendor | Out-Null

# 1. Fetch WebView2 NuGet DLLs if missing
$coreDll = Join-Path $vendor "Microsoft.Web.WebView2.Core.dll"
if (-not (Test-Path $coreDll)) {
    Write-Host "[1/5] Downloading Microsoft.Web.WebView2 SDK DLLs..."
    $zip = Join-Path $vendor "webview2.zip"
    $extract = Join-Path $vendor "pkg"
    Invoke-WebRequest -Uri "https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/1.0.2903.40" -OutFile $zip -UseBasicParsing
    Expand-Archive -Path $zip -DestinationPath $extract -Force
    Copy-Item "$extract\lib\net462\Microsoft.Web.WebView2.Core.dll" $vendor -Force
    Copy-Item "$extract\lib\net462\Microsoft.Web.WebView2.WinForms.dll" $vendor -Force
    Copy-Item "$extract\runtimes\win-x64\native\WebView2Loader.dll" $vendor -Force
    Remove-Item $zip, $extract -Recurse -Force
} else {
    Write-Host "[1/5] WebView2 SDK DLLs already present."
}

# 2. Compile C# Windows overlay daemon
Write-Host "[2/5] Building agy-splash-launcher.exe..."
powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "build-launcher.ps1")

# 3. Generate default boot voice WAVs if missing
$audioDir = Join-Path $root "audio"
if (-not (Test-Path (Join-Path $audioDir "cyber-zh.wav"))) {
    Write-Host "[3/5] Generating default boot voice audio..."
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "generate-voices.ps1")
} else {
    Write-Host "[3/5] Boot voice files already present."
}

# 4. Install Node dependencies & bundle MCP App single-file UI
Write-Host "[4/5] Building MCP App control panel..."
Push-Location (Join-Path $root "server")
& npm.cmd install --no-audit --no-fund --cache (Join-Path $root ".npm-cache")
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "npm install failed" }
& npm.cmd run build:ui
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "build:ui failed" }
Pop-Location
Remove-Item (Join-Path $root ".npm-cache") -Recurse -Force -ErrorAction SilentlyContinue

# 5. Install into Antigravity plugins directory
if (-not $SkipPluginInstall) {
    Write-Host "[5/5] Installing Antigravity plugin..."
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "install-plugin.ps1")
}

if ($EnableAutoStart) {
    $installedExe = "$env:USERPROFILE\.gemini\config\plugins\antigravity-splash\launcher\bin\agy-splash-launcher.exe"
    Set-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run" -Name "AntigravityCyberSplash" -Value "`"$installedExe`" --daemon"
    Write-Host "Enabled Windows auto-start for tray daemon."
}

Write-Host "Setup complete!"
