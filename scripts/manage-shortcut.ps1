param(
    [ValidateSet("status", "install", "restore", "create-desktop")]
    [string]$Action = "status",
    [string]$LauncherExe = "",
    [string]$DataDir = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

if (-not $LauncherExe) {
    $LauncherExe = Join-Path $root "launcher\bin\agy-splash-launcher.exe"
}
if (-not $DataDir) {
    $DataDir = Join-Path $root "data"
}
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
$backupPath = Join-Path $DataDir "shortcuts-backup.json"

$defaultTarget = Join-Path $env:LOCALAPPDATA "Programs\antigravity\Antigravity.exe"
$desktopDir = [Environment]::GetFolderPath("Desktop")
$startMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
$taskbarDir = Join-Path $env:APPDATA "Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"

function Find-AntigravityShortcuts {
    $found = @()
    foreach ($dir in @($desktopDir, $startMenuDir, $taskbarDir)) {
        if ($dir -and (Test-Path $dir)) {
            $items = Get-ChildItem -Path $dir -Recurse -Filter "*Antigravity*.lnk" -ErrorAction SilentlyContinue
            foreach ($it in $items) { $found += $it.FullName }
        }
    }
    return ($found | Select-Object -Unique)
}

$wsh = New-Object -ComObject WScript.Shell

if ($Action -eq "status") {
    $shortcuts = @()
    foreach ($p in (Find-AntigravityShortcuts)) {
        $sc = $wsh.CreateShortcut($p)
        $isHooked = ($sc.TargetPath -ieq $LauncherExe)
        $shortcuts += [PSCustomObject]@{
            path = $p
            targetPath = $sc.TargetPath
            arguments = $sc.Arguments
            hooked = $isHooked
        }
    }
    $result = [PSCustomObject]@{
        launcherExists = (Test-Path $LauncherExe)
        launcherExe = $LauncherExe
        defaultTarget = $defaultTarget
        backupExists = (Test-Path $backupPath)
        shortcuts = $shortcuts
    }
    $result | ConvertTo-Json -Depth 5
    exit 0
}

if ($Action -eq "create-desktop") {
    if (-not (Test-Path $LauncherExe)) { throw "Launcher not found: $LauncherExe" }
    $lnkPath = Join-Path $desktopDir "Antigravity (Cyber Boot).lnk"
    $sc = $wsh.CreateShortcut($lnkPath)
    $sc.TargetPath = $LauncherExe
    $sc.Arguments = "--target `"$defaultTarget`" -- --remote-debugging-port=0"
    $sc.WorkingDirectory = Split-Path -Parent $LauncherExe
    if (Test-Path $defaultTarget) { $sc.IconLocation = "$defaultTarget,0" }
    $sc.Description = "Launch Antigravity with Cyber Mecha Splash Animation"
    $sc.Save()
    [PSCustomObject]@{ ok = $true; created = $lnkPath } | ConvertTo-Json
    exit 0
}

if ($Action -eq "install") {
    if (-not (Test-Path $LauncherExe)) { throw "Launcher not found: $LauncherExe" }
    $paths = Find-AntigravityShortcuts
    $backup = @{}
    if (Test-Path $backupPath) {
        $existing = Get-Content $backupPath -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($prop in $existing.PSObject.Properties) {
            $backup[$prop.Name] = $prop.Value
        }
    }

    $updated = @()
    foreach ($p in $paths) {
        $sc = $wsh.CreateShortcut($p)
        if ($sc.TargetPath -ieq $LauncherExe) { continue }
        $origTarget = if ($sc.TargetPath) { $sc.TargetPath } else { $defaultTarget }
        $origArgs = if ($sc.Arguments) { $sc.Arguments } else { "" }
        $origWorkDir = $sc.WorkingDirectory
        $origIcon = $sc.IconLocation

        if (-not $backup.ContainsKey($p)) {
            $backup[$p] = @{
                targetPath = $origTarget
                arguments = $origArgs
                workingDirectory = $origWorkDir
                iconLocation = $origIcon
            }
        }

        $sc.TargetPath = $LauncherExe
        $passArgs = if ($origArgs) { "--target `"$origTarget`" -- $origArgs" } else { "--target `"$origTarget`"" }
        $sc.Arguments = $passArgs
        $sc.WorkingDirectory = Split-Path -Parent $LauncherExe
        $sc.IconLocation = "$origTarget,0"
        $sc.Save()
        $updated += $p
    }

    $backup | ConvertTo-Json -Depth 5 | Set-Content -Path $backupPath -Encoding UTF8
    [PSCustomObject]@{ ok = $true; updated = $updated; backupPath = $backupPath } | ConvertTo-Json -Depth 4
    exit 0
}

if ($Action -eq "restore") {
    if (-not (Test-Path $backupPath)) {
        [PSCustomObject]@{ ok = $true; restored = @(); message = "No backup file found." } | ConvertTo-Json
        exit 0
    }
    $backup = Get-Content $backupPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $restored = @()
    foreach ($prop in $backup.PSObject.Properties) {
        $p = $prop.Name
        $info = $prop.Value
        if (Test-Path $p) {
            $sc = $wsh.CreateShortcut($p)
            $sc.TargetPath = $info.targetPath
            $sc.Arguments = $info.arguments
            $sc.WorkingDirectory = $info.workingDirectory
            $sc.IconLocation = $info.iconLocation
            $sc.Save()
            $restored += $p
        }
    }
    Remove-Item $backupPath -Force -ErrorAction SilentlyContinue
    [PSCustomObject]@{ ok = $true; restored = $restored } | ConvertTo-Json -Depth 4
    exit 0
}
