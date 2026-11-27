param(
    [string]$PluginDir = "$env:USERPROFILE\.gemini\config\plugins\antigravity-splash"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

New-Item -ItemType Directory -Force -Path $PluginDir | Out-Null

# Copy plugin manifest, mcp_config, assets, skills
Copy-Item "$root\plugin\*" $PluginDir -Recurse -Force
Copy-Item "$root\config.default.json" $PluginDir -Force

# Copy themes, audio, scripts in-place (avoids failing on locked directory handles)
foreach ($sub in @("themes", "audio", "scripts")) {
    $dest = Join-Path $PluginDir $sub
    New-Item -ItemType Directory -Force -Path $dest | Out-Null
    Copy-Item (Join-Path $root "$sub\*") $dest -Recurse -Force
}

$launcherDest = Join-Path $PluginDir "launcher\bin"
New-Item -ItemType Directory -Force -Path $launcherDest | Out-Null
Copy-Item "$root\launcher\bin\*" $launcherDest -Force

$serverDest = Join-Path $PluginDir "server"
New-Item -ItemType Directory -Force -Path $serverDest | Out-Null
Copy-Item "$root\server\mcp-server.mjs" $serverDest -Force
Copy-Item "$root\server\package.json" $serverDest -Force
$uiDistDest = Join-Path $serverDest "ui\dist"
New-Item -ItemType Directory -Force -Path $uiDistDest | Out-Null
Copy-Item "$root\server\ui\dist\panel.html" $uiDistDest -Force

# Copy node_modules cleanly (using robocopy for speed on Windows)
$nmSrc = Join-Path $root "server\node_modules"
$nmDest = Join-Path $serverDest "node_modules"
if (Test-Path $nmSrc) {
    robocopy $nmSrc $nmDest /MIR /NFL /NDL /NJH /NJS /NC /NS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit code $LASTEXITCODE" }
}

Write-Host "Installed Antigravity plugin to: $PluginDir"
Get-ChildItem $PluginDir | Select-Object Name
