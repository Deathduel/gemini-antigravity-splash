$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$docsDir = Join-Path $root "docs"
New-Item -ItemType Directory -Force -Path $docsDir | Out-Null

$edge = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $edge) { throw "msedge.exe not found" }

# 1. Create a temporary static snapshot HTML of cyber-mecha-v1 frozen at its peak visual state
$mechaSrc = Get-Content (Join-Path $root "themes\cyber-mecha-v1\index.html") -Raw -Encoding UTF8
$mechaHead = @'
<style>
  .shutter { display: none !important; }
  #introLayer, .reactor-wrap, .telemetry-panel, .clamp-arm, .log-item { transition: none !important; opacity: 1 !important; transform: none !important; }
  .subtitle-bar { transition: none !important; opacity: 1 !important; }
</style>
<script>
window.AGY_SPLASH_INIT = {
  config: {
    tagline: "ANTIGRAVITY // NEURAL CORE",
    subtitle: "Antigravity neural core online. Gravity dampeners engaged.",
    accentColor: "#00f0ff",
    secondaryColor: "#ff2a6d",
    introDurationMs: 3600,
    audio: { sfxEnabled: false, voiceEnabled: false }
  }
};
</script>
'@
$mechaHook = @'
<script>
window.addEventListener("load", () => {
  if (window.__agyUpdateConfig) window.__agyUpdateConfig(window.AGY_SPLASH_INIT);
  const st = document.getElementById("stage");
  st.classList.remove("phase-idle", "phase-ambient");
  st.classList.add("phase-intro", "intro-active");
  document.getElementById("subtitleBar").textContent = "Antigravity neural core online. Gravity dampeners engaged.";
  document.getElementById("subtitleBar").classList.add("has-text");
  document.querySelectorAll(".log-item").forEach(el => el.classList.add("show"));
  document.getElementById("logVal0").textContent = "[UNLOCKED]"; document.getElementById("logVal0").classList.remove("warn");
  document.getElementById("logVal1").textContent = "[100.0% SYNC]"; document.getElementById("logVal1").classList.remove("warn");
  document.getElementById("logVal2").textContent = "[SYNCED 100%]"; document.getElementById("logVal2").classList.remove("warn");
  document.getElementById("voiceBusVal").textContent = "[TX ACTIVE]";
  document.getElementById("voiceState").textContent = "TRANSMITTING";
  document.getElementById("logVal4").textContent = "[ONLINE]"; document.getElementById("logVal4").classList.remove("warn"); document.getElementById("logVal4").classList.add("hot");
  document.getElementById("statusText").textContent = "ONLINE";
  document.getElementById("clockTag").textContent = "BOOT SEQ 03.18s";
  document.getElementById("modeTag").textContent = "BOOT SEQUENCE";
  document.getElementById("progressFill").style.width = "88%";
  document.getElementById("globalProgressFill").style.width = "88%";
  document.getElementById("pctText").textContent = "88%";
  const c = document.getElementById("spectrumCanvas");
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, c.width, c.height);
  const bars = [0.22,0.45,0.72,0.88,0.64,0.92,0.55,0.78,0.95,0.62,0.48,0.82,0.71,0.36,0.65,0.89,0.58,0.42,0.76,0.52,0.38,0.61,0.44,0.29,0.35,0.24];
  const bw = (c.width - (bars.length + 1) * 3) / bars.length;
  bars.forEach((amp, i) => {
    const bh = amp * (c.height - 6);
    ctx.fillStyle = amp > 0.72 ? "#ff2a6d" : "#00f0ff";
    ctx.fillRect(3 + i * (bw + 3), c.height - bh - 2, bw, bh);
  });
});
</script>
'@
$tmpMecha = Join-Path $docsDir "_tmp_mecha.html"
$mechaPatched = $mechaSrc.Replace("</head>", $mechaHead + "</head>").Replace("</body>", $mechaHook + "</body>")
Set-Content -Path $tmpMecha -Value $mechaPatched -Encoding UTF8

# 2. Create a static snapshot HTML of Cyber Splash v1.2 control panel with realistic state populated
$panelTpl = Get-Content (Join-Path $root "server\ui\template.html") -Raw -Encoding UTF8
$panelMock = @'
<script>
const $ = id => document.getElementById(id);
$("daemonBadge").textContent = "托盘守护运行中 · 已自启";
$("daemonBadge").className = "badge active";
$("autoStartBtn").textContent = "🚫 关闭开机自启";
const themes = [
  { id: "cyber-mecha-v1", name: "Cyber Mecha Core", desc: "重装赛博机甲启动舱：6 层工业齿轮转盘、液压快门、HUD 自检与实时语音频谱。", active: true, imported: false },
  { id: "orbital-overdrive", name: "Orbital Overdrive", desc: "极速赛博霓虹版：黑曜石全息星环、同步进度条与机械脉冲声效。", active: false, imported: false },
  { id: "custom-antigravity-mp4", name: "Custom Cyberpunk MP4", desc: "导入视频（支持 cover/contain 适配与 AI 神经语音替换）", active: false, imported: true }
];
const grid = $("themeGrid");
themes.forEach(t => {
  const d = document.createElement("div");
  d.className = "theme-card" + (t.active ? " active" : "");
  d.innerHTML = `<div class="theme-top"><div class="theme-title">${t.name}</div><span class="theme-tag">${t.imported ? "已导入" : "内置"}</span></div><div class="theme-id">${t.id}</div><div class="theme-desc">${t.desc}</div>`;
  grid.appendChild(d);
});
$("voicePreset").innerHTML = `<option>中文 · 反重力核心上线（内置）</option>`;
$("tagline").value = "ANTIGRAVITY // NEURAL CORE";
$("subtitle").value = "Antigravity neural core online. Gravity dampeners engaged.";
$("neuralTextInput").value = "指挥官，反重力核心已上线，神经链路同步完成。";
$("localClonerBadge").textContent = "本地 GPU F5-TTS 可一键部署";
$("localClonerBadge").className = "badge active";
const profiles = [
  { id: "vp-katheryne", name: "凯瑟琳 · 冒险家协会", refText: "向着星辰与深渊，欢迎来到冒险家协会。", cloud: true, active: true },
  { id: "vp-jarvis", name: "Mecha Tactical AI", refText: "Neural core initialized. All systems nominal.", cloud: false, active: false }
];
const vpGrid = $("voiceProfileGrid");
profiles.forEach(p => {
  const d = document.createElement("div");
  d.className = "theme-card" + (p.active ? " active" : "");
  d.innerHTML = `<div class="theme-top"><div class="theme-title">🎙 ${p.name}</div><span class="theme-tag">${p.cloud ? "云端已缓存" : "本地参考"}</span></div><div class="theme-id">${p.id}</div><div class="theme-desc">参考原文：${p.refText}</div>`;
  vpGrid.appendChild(d);
});
$("cloneTextInput").value = "指挥官，反重力核心已全面启动，祝你今天写码顺利。";
</script>
'@
$tmpPanel = Join-Path $docsDir "_tmp_panel.html"
$panelPatched = $panelTpl.Replace("<!-- INLINE_SCRIPT -->", $panelMock)
Set-Content -Path $tmpPanel -Value $panelPatched -Encoding UTF8

$mechaPng = Join-Path $docsDir "preview-mecha.png"
$panelPng = Join-Path $docsDir "preview-panel.png"
$tmpProfile = Join-Path $docsDir "_tmp_edge_profile"
New-Item -ItemType Directory -Force -Path $tmpProfile | Out-Null

$mechaUri = ([System.Uri]$tmpMecha).AbsoluteUri
$panelUri = ([System.Uri]$tmpPanel).AbsoluteUri

Start-Process -FilePath $edge -ArgumentList "--headless=new","--disable-gpu","--no-sandbox","--user-data-dir=`"$tmpProfile`"","--window-size=1280,720","--virtual-time-budget=2200","--screenshot=`"$mechaPng`"","`"$mechaUri`"" -Wait -NoNewWindow
Start-Process -FilePath $edge -ArgumentList "--headless=new","--disable-gpu","--no-sandbox","--user-data-dir=`"$tmpProfile`"","--window-size=1120,1860","--virtual-time-budget=1500","--screenshot=`"$panelPng`"","`"$panelUri`"" -Wait -NoNewWindow

Remove-Item $tmpMecha, $tmpPanel, $tmpProfile -Recurse -Force -ErrorAction SilentlyContinue
Get-Item $mechaPng, $panelPng | Select-Object Name, Length
