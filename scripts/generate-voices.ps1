param(
    [string]$OutDir = "$PSScriptRoot\..\audio"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

Add-Type -AssemblyName System.Speech

function Generate-Voice {
    param(
        [string]$FileName,
        [string]$Text,
        [string]$PreferredVoice,
        [int]$Rate = 1
    )
    $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
    try {
        $installed = $synth.GetInstalledVoices() | Where-Object { $_.Enabled }
        $match = $installed | Where-Object { $_.VoiceInfo.Name -like "*$PreferredVoice*" } | Select-Object -First 1
        if ($match) {
            $synth.SelectVoice($match.VoiceInfo.Name)
        }
        $synth.Rate = $Rate
        $synth.Volume = 100
        $outPath = Join-Path $OutDir $FileName
        $synth.SetOutputToWaveFile($outPath)
        $synth.Speak($Text)
        $synth.SetOutputToNull()
        Write-Host "Generated: $outPath"
    }
    finally {
        $synth.Dispose()
    }
}

Generate-Voice -FileName "cyber-zh.wav" -Text "反重力核心已上线。机械锁止解除，神经链路同步完成。" -PreferredVoice "Huihui" -Rate 1
Generate-Voice -FileName "tactical-zh.wav" -Text "系统自检通过，反重力引擎已就绪，欢迎回来。" -PreferredVoice "Huihui" -Rate 1
Generate-Voice -FileName "cyber-en.wav" -Text "Antigravity neural core online. Gravity dampeners engaged. Welcome back, pilot." -PreferredVoice "Zira" -Rate 1
Generate-Voice -FileName "tactical-en.wav" -Text "System boot sequence complete. All systems nominal. Antigravity ready." -PreferredVoice "Zira" -Rate 1
