param(
    [ValidateSet("animation", "voice")]
    [string]$Kind = "animation"
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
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
    $dlg.Title = "Select Boot Voice Audio"
    $dlg.Filter = "Audio (*.wav;*.mp3;*.ogg;*.m4a)|*.wav;*.mp3;*.ogg;*.m4a|All Files (*.*)|*.*"
} else {
    $dlg.Title = "Import Boot Animation (Video / GIF / Image / HTML)"
    $dlg.Filter = "Supported (*.mp4;*.webm;*.mov;*.gif;*.webp;*.png;*.jpg;*.jpeg;*.svg;*.html)|*.mp4;*.webm;*.mov;*.gif;*.webp;*.png;*.jpg;*.jpeg;*.svg;*.html|Video (*.mp4;*.webm;*.mov)|*.mp4;*.webm;*.mov|Image/GIF (*.gif;*.webp;*.png;*.jpg;*.svg)|*.gif;*.webp;*.png;*.jpg;*.svg|HTML (*.html)|*.html|All Files (*.*)|*.*"
}

$res = $dlg.ShowDialog($owner)
$owner.Dispose()

if ($res -eq [System.Windows.Forms.DialogResult]::OK -and $dlg.FileName) {
    $b64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($dlg.FileName))
    [PSCustomObject]@{ cancelled = $false; pathBase64 = $b64 } | ConvertTo-Json -Compress
} else {
    [PSCustomObject]@{ cancelled = $true; pathBase64 = "" } | ConvertTo-Json -Compress
}
