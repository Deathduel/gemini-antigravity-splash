param(
    [string]$VenvDir = "$env:LOCALAPPDATA\AgySplashLauncher\cloner-venv",
    [switch]$CpuOnly
)

$ErrorActionPreference = "Stop"

Write-Host "=== Gemini Antigravity Cyber Splash · 本地零样本声音克隆环境安装器 (F5-TTS) ===" -ForegroundColor Cyan
Write-Host "目标隔离虚拟环境: $VenvDir (不会污染系统 Python)"

# Prefer Python 3.12 (best PyTorch + F5-TTS compatibility), fallback to default python
$pyExe = $null
try {
    $p312 = (& py -3.12 -c "import sys; print(sys.executable)" 2>$null)
    if ($p312 -and (Test-Path $p312.Trim())) { $pyExe = $p312.Trim() }
} catch {}
if (-not $pyExe) {
    $pyCmd = Get-Command python -ErrorAction SilentlyContinue
    if ($pyCmd) { $pyExe = $pyCmd.Source }
}
if (-not $pyExe) {
    throw "未找到 Python 3.10–3.12。请先安装 Python 3.12 后重试。"
}
Write-Host "[1/4] 使用 Python: $pyExe"

if (-not (Test-Path (Join-Path $VenvDir "Scripts\python.exe"))) {
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $VenvDir) | Out-Null
    & $pyExe -m venv $VenvDir
}

$venvPy = Join-Path $VenvDir "Scripts\python.exe"
$venvPip = Join-Path $VenvDir "Scripts\pip.exe"

Write-Host "[2/4] 升级 pip..."
& $venvPy -m pip install --upgrade pip

if ($CpuOnly) {
    Write-Host "[3/4] 安装 CPU 版 PyTorch..."
    & $venvPip install torch torchaudio
} else {
    Write-Host "[3/4] 安装 NVIDIA CUDA 版 PyTorch (适配 RTX 3060 等显卡)..."
    & $venvPip install torch torchaudio --index-url https://download.pytorch.org/whl/cu124
}

Write-Host "[4/4] 安装 F5-TTS 零样本声音克隆引擎..."
& $venvPip install f5-tts soundfile

Write-Host ""
Write-Host "本地 F5-TTS 声音克隆引擎安装完成！" -ForegroundColor Green
Write-Host "回到 Antigravity -> Cyber Splash 面板 -> 音色学习与声音克隆，选择「本地 GPU (F5-TTS)」即可离线免费克隆任意音色。"
Write-Host "提示：首次合成会自动从 HuggingFace/ModelScope 下载 F5-TTS 权重（约 1.2GB），后续合成仅需数秒。"
