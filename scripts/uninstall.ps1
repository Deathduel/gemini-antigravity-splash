param(
    [switch]$KeepUserData,
    [switch]$Force
)

$ErrorActionPreference = "Continue"

$pluginDir = "$env:USERPROFILE\.gemini\config\plugins\antigravity-splash"
$dataDir = "$env:USERPROFILE\.gemini\antigravity\plugin_data\antigravity-splash"
$cacheDir = "$env:LOCALAPPDATA\AgySplashLauncher"

if (-not $Force) {
    $ans = Read-Host "确认彻底卸载 Antigravity Cyber Splash 插件并清理自启项与缓存吗？(y/N)"
    if ($ans -notin @("y", "Y", "yes", "YES")) {
        Write-Host "已取消卸载。"
        exit 0
    }
}

Write-Host "[1/5] 停止托盘守护进程..."
Get-Process -Name "agy-splash-launcher" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 400

Write-Host "[2/5] 清理 Windows 开机自启注册表项与计划任务..."
Remove-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run" -Name "AntigravityCyberSplash" -ErrorAction SilentlyContinue
schtasks.exe /Delete /TN "AntigravityCyberSplashDaemon" /F 2>$null | Out-Null

Write-Host "[3/5] 还原可能被接管的快捷方式..."
$shortcutScript = Join-Path $pluginDir "scripts\manage-shortcut.ps1"
if (Test-Path $shortcutScript) {
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File $shortcutScript -Action restore -DataDir $dataDir 2>$null | Out-Null
}
$desktopCyber = Join-Path ([Environment]::GetFolderPath("Desktop")) "Antigravity (Cyber Boot).lnk"
if (Test-Path $desktopCyber) { Remove-Item $desktopCyber -Force -ErrorAction SilentlyContinue }

Write-Host "[4/5] 移除 WebView2 缓存与运行日志..."
if (Test-Path $cacheDir) { Remove-Item $cacheDir -Recurse -Force -ErrorAction SilentlyContinue }

Write-Host "[5/5] 移除插件目录..."
if (Test-Path $pluginDir) {
    # Wait briefly if MCP server is releasing handles, then remove cleanly
    Start-Sleep -Milliseconds 300
    Remove-Item $pluginDir -Recurse -Force -ErrorAction SilentlyContinue
    if (Test-Path $pluginDir) {
        # Schedule deferred cleanup for any locked Node MCP handle
        Start-Process -WindowStyle Hidden -FilePath "cmd.exe" -ArgumentList "/c ping 127.0.0.1 -n 3 >nul & rmdir /s /q `"$pluginDir`""
    }
}

if (-not $KeepUserData -and (Test-Path $dataDir)) {
    Remove-Item $dataDir -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "Antigravity Cyber Splash 已彻底卸载完成（零残留，Antigravity 本体不受任何影响）。"
