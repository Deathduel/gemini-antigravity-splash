param(
    [string]$Version = "1.0.0"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$distDir = Join-Path $root "dist"
$stageDir = Join-Path $distDir "antigravity-splash"
$zipPath = Join-Path $distDir "gemini-antigravity-splash-v$Version-win-x64.zip"

if (Test-Path $stageDir) { Remove-Item $stageDir -Recurse -Force }
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
New-Item -ItemType Directory -Force -Path $stageDir | Out-Null

# Copy plugin bundle ready to drop into ~/.gemini/config/plugins/antigravity-splash
Copy-Item "$root\plugin\*" $stageDir -Recurse -Force
Copy-Item "$root\config.default.json" $stageDir -Force
Copy-Item "$root\README.md" $stageDir -Force
Copy-Item "$root\LICENSE" $stageDir -Force

foreach ($sub in @("themes", "audio", "scripts")) {
    $dest = Join-Path $stageDir $sub
    New-Item -ItemType Directory -Force -Path $dest | Out-Null
    Copy-Item (Join-Path $root "$sub\*") $dest -Recurse -Force
}

$launcherDest = Join-Path $stageDir "launcher\bin"
New-Item -ItemType Directory -Force -Path $launcherDest | Out-Null
Copy-Item "$root\launcher\bin\*" $launcherDest -Force

$serverDest = Join-Path $stageDir "server"
$uiDistDest = Join-Path $serverDest "ui\dist"
New-Item -ItemType Directory -Force -Path $uiDistDest | Out-Null
Copy-Item "$root\server\ui\dist\panel.html" $uiDistDest -Force

# Bundle mcp-server.mjs with esbuild into a single zero-dependency ESM file (no node_modules needed!)
$esbuildBin = Join-Path $root "server\node_modules\.bin\esbuild.cmd"
$bundledServer = Join-Path $serverDest "mcp-server.mjs"
$esmBanner = 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);'
& $esbuildBin (Join-Path $root "server\mcp-server.mjs") `
    --bundle --platform=node --format=esm --target=node18 `
    --banner:js="$esmBanner" `
    --outfile="$bundledServer"
if ($LASTEXITCODE -ne 0) { throw "esbuild server bundle failed" }

# Add one-click release installer & uninstaller scripts at root of zip
$releaseInstall = @'
param([switch]$NoAutoStart)
$ErrorActionPreference = "Stop"
$dest = "$env:USERPROFILE\.gemini\config\plugins\antigravity-splash"
$dataDir = "$env:USERPROFILE\.gemini\antigravity\plugin_data\antigravity-splash"
Get-Process -Name "agy-splash-launcher" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 250
New-Item -ItemType Directory -Force -Path $dest, $dataDir | Out-Null
Copy-Item "$PSScriptRoot\*" $dest -Recurse -Force -Exclude "install.ps1","uninstall.ps1"
$exe = Join-Path $dest "launcher\bin\agy-splash-launcher.exe"
if (-not $NoAutoStart) {
    Set-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run" -Name "AntigravityCyberSplash" -Value "`"$exe`" --daemon"
}
Start-Process -FilePath $exe -ArgumentList "--data-dir","`"$dataDir`"" -WorkingDirectory (Split-Path -Parent $exe)
Write-Host "Installed Gemini Antigravity Cyber Splash to: $dest"
Write-Host "Tray daemon started (auto-start enabled). Open Antigravity -> Sidebar -> Cyber Splash to customize."
'@
Set-Content -Path (Join-Path $stageDir "install.ps1") -Value $releaseInstall -Encoding UTF8
Copy-Item (Join-Path $root "scripts\uninstall.ps1") (Join-Path $stageDir "uninstall.ps1") -Force

Compress-Archive -Path "$stageDir\*" -DestinationPath $zipPath -CompressionLevel Optimal -Force
Remove-Item $stageDir -Recurse -Force

$zipInfo = Get-Item $zipPath
Write-Host "Packaged release archive: $($zipInfo.FullName) ($([math]::Round($zipInfo.Length / 1MB, 2)) MB)"
