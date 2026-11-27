$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$vendor = Join-Path $root "launcher\vendor"
$src = Join-Path $root "launcher\src\Program.cs"
$outDir = Join-Path $root "launcher\bin"
$outExe = Join-Path $outDir "agy-splash-launcher.exe"
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

if (-not (Test-Path $csc)) {
    throw "csc.exe not found at $csc"
}

New-Item -ItemType Directory -Force -Path $outDir | Out-Null

# Copy WebView2 runtime DLLs alongside the launcher executable
Copy-Item (Join-Path $vendor "Microsoft.Web.WebView2.Core.dll") $outDir -Force
Copy-Item (Join-Path $vendor "Microsoft.Web.WebView2.WinForms.dll") $outDir -Force
Copy-Item (Join-Path $vendor "WebView2Loader.dll") $outDir -Force

# Optional: extract icon from Antigravity.exe or compile cleanly as Windows GUI app (/target:winexe)
$args = @(
    "/nologo",
    "/target:winexe",
    "/platform:x64",
    "/optimize+",
    "/out:$outExe",
    "/reference:System.dll",
    "/reference:System.Core.dll",
    "/reference:System.Drawing.dll",
    "/reference:System.Windows.Forms.dll",
    "/reference:System.Web.Extensions.dll",
    "/reference:$vendor\Microsoft.Web.WebView2.Core.dll",
    "/reference:$vendor\Microsoft.Web.WebView2.WinForms.dll",
    $src
)

& $csc @args
if ($LASTEXITCODE -ne 0) {
    throw "Compilation failed with exit code $LASTEXITCODE"
}

Get-Item $outExe | Select-Object Name, Length, LastWriteTime
Write-Host "Built launcher successfully: $outExe"
