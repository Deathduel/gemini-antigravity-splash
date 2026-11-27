param(
    [string]$Repo = "Deathduel/gemini-antigravity-splash",
    [string]$Version = "1.0.0",
    [switch]$Private
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$zipPath = Join-Path $root "dist\gemini-antigravity-splash-v$Version-win-x64.zip"

if (-not (Test-Path $zipPath)) {
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "package-release.ps1") -Version $Version
}

# Inherit Windows system proxy automatically if HTTPS_PROXY is not already set
if (-not $env:HTTPS_PROXY) {
    $inet = Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings" -ErrorAction SilentlyContinue
    if ($inet.ProxyEnable -eq 1 -and $inet.ProxyServer) {
        $proxyUrl = if ($inet.ProxyServer -match '^https?://') { $inet.ProxyServer } else { "http://$($inet.ProxyServer)" }
        $env:HTTPS_PROXY = $proxyUrl
        $env:HTTP_PROXY = $proxyUrl
        Write-Host "Using Windows system proxy: $proxyUrl"
    }
}

Push-Location $root

$visibilityFlag = if ($Private) { "--private" } else { "--public" }
$ErrorActionPreference = "Continue"
$exists = gh repo view $Repo --json url 2>$null
$ErrorActionPreference = "Stop"

if (-not $exists) {
    gh repo create $Repo $visibilityFlag --source . --remote origin --push --description "Zero-intrusion cyberpunk mecha startup animation, boot voice & custom animation importer plugin for Antigravity (Windows)"
} else {
    if ((git remote) -notcontains "origin") {
        git remote add origin "https://github.com/$Repo.git"
    }
    git push -u origin main
}

$notes = @"
## Antigravity Cyber Splash v$Version

零侵入式赛博朋克机械质感 Antigravity 开机动画、机甲语音与自定义动画导入插件（Windows 10/11）。

### 安装方式
下载下方 ``antigravity-splash-v$Version-win-x64.zip`` 解压后运行：

``````powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
``````
"@

$tmpNotes = Join-Path $env:TEMP "agy-splash-release-notes.md"
Set-Content -Path $tmpNotes -Value $notes -Encoding UTF8

$ErrorActionPreference = "Continue"
$rel = gh release view "v$Version" --repo $Repo 2>$null
$ErrorActionPreference = "Stop"

if ($rel) {
    gh release upload "v$Version" $zipPath --repo $Repo --clobber
} else {
    gh release create "v$Version" $zipPath --repo $Repo --title "v$Version - Antigravity Cyber Splash" --notes-file $tmpNotes
}

Remove-Item $tmpNotes -Force -ErrorAction SilentlyContinue
Pop-Location
Write-Host "Published successfully to https://github.com/$Repo"
