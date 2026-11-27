param(
    [ValidateSet("animation", "voice")]
    [string]$Kind = "animation"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms

# Use a hidden topmost owner form so the OpenFileDialog always pops up in front of Antigravity
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$owner.ShowInTaskbar = $false
$owner.WindowState = [System.Windows.Forms.FormWindowState]::Minimized
$owner.Show()
$owner.Hide()

$dlg = New-Object System.Windows.Forms.OpenFileDialog
$dlg.CheckFileExists = $true
$dlg.Multiselect = $false

if ($Kind -eq "voice") {
    $dlg.Title = "选择自定义开机语音文件"
    $dlg.Filter = "音频文件 (*.wav;*.mp3;*.ogg;*.m4a)|*.wav;*.mp3;*.ogg;*.m4a|所有文件 (*.*)|*.*"
} else {
    $dlg.Title = "导入开机动画（支持视频 / GIF / 图片 / HTML）"
    $dlg.Filter = "所有支持格式 (*.mp4;*.webm;*.mov;*.gif;*.webp;*.png;*.jpg;*.jpeg;*.svg;*.html)|*.mp4;*.webm;*.mov;*.gif;*.webp;*.png;*.jpg;*.jpeg;*.svg;*.html|视频 (*.mp4;*.webm;*.mov)|*.mp4;*.webm;*.mov|动图与图片 (*.gif;*.webp;*.png;*.jpg;*.svg)|*.gif;*.webp;*.png;*.jpg;*.svg|网页动画 (*.html)|*.html|所有文件 (*.*)|*.*"
}

$res = $dlg.ShowDialog($owner)
$owner.Dispose()

if ($res -eq [System.Windows.Forms.DialogResult]::OK -and $dlg.FileName) {
    [PSCustomObject]@{ cancelled = $false; path = $dlg.FileName } | ConvertTo-Json -Compress
} else {
    [PSCustomObject]@{ cancelled = $true; path = "" } | ConvertTo-Json -Compress
}
