import fs from "node:fs";
import path from "node:path";
import { spawn, execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArg(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

const PLUGIN_ROOT = parseArg("--plugin-root", path.resolve(__dirname, ".."));
const DATA_DIR = parseArg("--data-dir", path.join(PLUGIN_ROOT, "data"));
const IMPORTED_THEMES_DIR = path.join(DATA_DIR, "imported_themes");
const IMPORTED_VOICES_DIR = path.join(DATA_DIR, "imported_voices");
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(IMPORTED_THEMES_DIR, { recursive: true });
fs.mkdirSync(IMPORTED_VOICES_DIR, { recursive: true });

const CONFIG_PATH = path.join(DATA_DIR, "config.json");
const CONTROL_PATH = path.join(DATA_DIR, "control.json");
const DEFAULT_CONFIG_PATH = path.join(PLUGIN_ROOT, "config.default.json");
const THEMES_DIR = path.join(PLUGIN_ROOT, "themes");
const AUDIO_DIR = path.join(PLUGIN_ROOT, "audio");
const PICK_FILE_SCRIPT = path.join(PLUGIN_ROOT, "scripts", "pick-file.ps1");
const LAUNCHER_EXE = path.join(PLUGIN_ROOT, "launcher", "bin", "agy-splash-launcher.exe");
const UI_HTML_PATH = path.join(__dirname, "ui", "dist", "panel.html");
const APP_URI = "ui://splash/panel.html";

const DEFAULT_CONFIG = {
  enabled: true,
  theme: "cyber-mecha-v1",
  playIntroOnLaunch: true,
  keepAmbientLoop: false,
  ambientOpacity: 0.22,
  introDurationMs: 3600,
  tagline: "ANTIGRAVITY // NEURAL CORE",
  subtitle: "Antigravity neural core online. Gravity dampeners engaged.",
  accentColor: "#00f0ff",
  secondaryColor: "#ff2a6d",
  customIntroVideo: "",
  customLoopVideo: "",
  audio: {
    sfxEnabled: true,
    voiceEnabled: true,
    voiceSource: "voice",
    voicePreset: "cyber-zh",
    customVoicePath: "",
    mechaFilter: true,
    volume: 0.85,
  },
};

function mergeConfig(base, patch) {
  if (!patch || typeof patch !== "object") return base;
  const out = { ...base, ...patch };
  out.audio = { ...(base.audio || {}), ...(patch.audio || {}) };
  return out;
}

function readConfig() {
  let base = structuredClone(DEFAULT_CONFIG);
  try {
    if (fs.existsSync(DEFAULT_CONFIG_PATH)) {
      base = mergeConfig(base, JSON.parse(fs.readFileSync(DEFAULT_CONFIG_PATH, "utf8")));
    }
  } catch {}
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      base = mergeConfig(base, JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")));
    }
  } catch {}
  return base;
}

function writeConfig(cfg) {
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), "utf8");
  return cfg;
}

function scanThemeFolder(dir, isImported) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const mPath = path.join(dir, d.name, "theme.json");
      let m = { id: d.name, name: d.name, description: "", imported: isImported };
      try {
        if (fs.existsSync(mPath)) {
          m = { ...m, ...JSON.parse(fs.readFileSync(mPath, "utf8")), imported: isImported };
        }
      } catch {}
      return m;
    });
}

function listThemes() {
  return [
    ...scanThemeFolder(THEMES_DIR, false),
    ...scanThemeFolder(IMPORTED_THEMES_DIR, true),
  ];
}

function listVoices() {
  const labels = {
    "cyber-zh": "中文 · 反重力核心上线（推荐）",
    "tactical-zh": "中文 · 系统自检通过",
    "cyber-en": "English · Neural Core Online",
    "tactical-en": "English · Boot Sequence Complete",
  };
  if (!fs.existsSync(AUDIO_DIR)) return [];
  return fs
    .readdirSync(AUDIO_DIR)
    .filter((f) => f.toLowerCase().endsWith(".wav") || f.toLowerCase().endsWith(".mp3"))
    .map((f) => {
      const id = path.basename(f, path.extname(f));
      return { id, file: f, label: labels[id] || id };
    });
}

function runPs(cmd) {
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", cmd],
      { windowsHide: true, timeout: 8000 },
      (err, stdout) => {
        if (err) resolve("");
        else resolve((stdout || "").trim());
      }
    );
  });
}

function runNativeFilePicker(kind) {
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", PICK_FILE_SCRIPT, "-Kind", kind],
      { windowsHide: true, timeout: 120000 },
      (err, stdout, stderr) => {
        if (err) {
          resolve({ cancelled: true, error: stderr || err.message });
          return;
        }
        try {
          const parsed = JSON.parse((stdout || "").trim() || '{"cancelled":true}');
          if (parsed.pathBase64) {
            parsed.path = Buffer.from(parsed.pathBase64, "base64").toString("utf8");
          }
          resolve(parsed);
        } catch {
          resolve({ cancelled: true });
        }
      }
    );
  });
}

function sanitizeId(name) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return `custom-${slug || "anim"}-${Date.now().toString(36).slice(-4)}`;
}

function buildMediaWrapperHtml(mediaFileName, mediaKind, displayName) {
  const isVideo = mediaKind === "video";
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>${displayName}</title>
<style>
  :root { --accent: #00f0ff; --secondary: #ff2a6d; }
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: #05070c; font-family: "Microsoft YaHei UI", sans-serif; }
  #stage { position: relative; width: 100vw; height: 100vh; display: flex; align-items: center; justify-content: center; background: #05070c; }
  video, img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .frame {
    position: absolute; inset: 10px; pointer-events: none; z-index: 3;
    border: 1px solid rgba(0, 240, 255, 0.25);
    box-shadow: inset 0 0 28px rgba(0, 240, 255, 0.1);
  }
  .subtitle {
    position: absolute; bottom: 52px; left: 50%; transform: translateX(-50%); z-index: 4;
    padding: 8px 22px; background: rgba(5, 9, 16, 0.72);
    border-left: 2px solid var(--accent); border-right: 2px solid var(--secondary);
    color: #f0fbff; font-size: 15px; letter-spacing: 2px;
    text-shadow: 0 0 10px rgba(0,240,255,0.5);
    display: none;
  }
  .subtitle.show { display: block; }
  .boot-progress {
    position: absolute; left: 24px; right: 24px; bottom: 18px; z-index: 5;
    display: flex; flex-direction: column; gap: 5px;
  }
  .boot-progress-head {
    display: flex; justify-content: space-between; font-size: 11px; letter-spacing: 2px;
    color: var(--accent); text-shadow: 0 0 8px rgba(0,240,255,0.6); font-family: Consolas, monospace;
  }
  .boot-progress-track {
    width: 100%; height: 5px; background: rgba(0, 240, 255, 0.16);
    border: 1px solid rgba(0, 240, 255, 0.35); overflow: hidden;
  }
  .boot-progress-fill {
    width: 0%; height: 100%;
    background: linear-gradient(90deg, var(--accent), #7ef9ff 65%, var(--secondary));
    box-shadow: 0 0 12px var(--accent);
  }
</style>
</head>
<body>
<div id="stage">
  ${
    isVideo
      ? `<video id="mediaEl" src="./${mediaFileName}" playsinline></video>`
      : `<img id="mediaEl" src="./${mediaFileName}" alt="${displayName}" />`
  }
  <div class="frame"></div>
  <div class="subtitle" id="subBar"></div>
  <div class="boot-progress" id="progressWrap">
    <div class="boot-progress-head"><span>SYSTEM BOOT // SYNC</span><span id="pctText">0%</span></div>
    <div class="boot-progress-track"><div class="boot-progress-fill" id="progressFill"></div></div>
  </div>
</div>
<script>
(function(){
  let init = window.AGY_SPLASH_INIT || { config: { audio: {} }, audioBaseUrl: "https://audio.local/" };
  let activeVoice = null;
  let activeAudioCtx = null;
  let rafId = 0;
  let curPhase = "idle";
  let introStart = 0;
  let targetTotalMs = 3600;
  let videoCompleted = false;
  let voiceCompleted = true;
  const mediaEl = document.getElementById("mediaEl");
  const subBar = document.getElementById("subBar");
  const progressWrap = document.getElementById("progressWrap");
  const progressFill = document.getElementById("progressFill");
  const pctText = document.getElementById("pctText");
  const isVideo = ${isVideo ? "true" : "false"};

  function postHost(m) { try { window.chrome.webview.postMessage(m); } catch (_) {} }
  function stopVoice() {
    try { if (activeVoice) { activeVoice.stop(); activeVoice = null; } } catch (_) {}
    try { if (activeAudioCtx) { activeAudioCtx.close().catch(() => {}); activeAudioCtx = null; } } catch (_) {}
  }
  function stopAllAudio() {
    stopVoice();
    if (isVideo) {
      try { mediaEl.pause(); mediaEl.muted = true; } catch (_) {}
    }
  }
  window.__agyStopAudio = stopAllAudio;

  function checkAllDone() {
    if (curPhase !== "intro") return;
    if (videoCompleted && voiceCompleted) {
      setTimeout(() => postHost("intro-done"), 150);
    }
  }

  function applyCfg() {
    const cfg = init.config || {};
    if (cfg.accentColor) document.documentElement.style.setProperty("--accent", cfg.accentColor);
    if (cfg.secondaryColor) document.documentElement.style.setProperty("--secondary", cfg.secondaryColor);
    const sub = (cfg.subtitle || "").trim();
    subBar.textContent = sub;
    subBar.classList.toggle("show", sub.length > 0);
  }

  function tickProgress(now) {
    if (curPhase !== "intro") { rafId = 0; return; }
    const elapsed = now - introStart;
    let totalMs = targetTotalMs;
    if (isVideo && mediaEl.duration > 0 && isFinite(mediaEl.duration)) {
      totalMs = Math.max(totalMs, mediaEl.duration * 1000);
    }
    let ratio = elapsed / Math.max(1200, totalMs);
    if (isVideo && voiceCompleted && mediaEl.duration > 0 && isFinite(mediaEl.duration)) {
      ratio = mediaEl.currentTime / mediaEl.duration;
    }
    if (!(videoCompleted && voiceCompleted)) ratio = Math.min(0.98, ratio);
    else ratio = 1;
    const clamped = Math.max(0, Math.min(1, ratio));
    progressFill.style.width = (clamped * 100).toFixed(1) + "%";
    pctText.textContent = Math.round(clamped * 100) + "%";
    rafId = requestAnimationFrame(tickProgress);
  }

  async function playVoice() {
    stopVoice();
    const audioCfg = init.config?.audio || {};
    if (audioCfg.voiceEnabled === false) {
      voiceCompleted = true;
      checkAllDone();
      return;
    }
    voiceCompleted = false;
    const url = init.customVoiceUrl || ((init.audioBaseUrl || "https://audio.local/") + (audioCfg.voicePreset || "cyber-zh") + ".wav");
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { voiceCompleted = true; checkAllDone(); return; }
      const ctx = new AC();
      activeAudioCtx = ctx;
      const resp = await fetch(url);
      if (!resp.ok) { voiceCompleted = true; checkAllDone(); return; }
      const decoded = await ctx.decodeAudioData(await resp.arrayBuffer());
      const minDur = Math.max(1600, Number(init.config?.introDurationMs || 3600));
      targetTotalMs = Math.max(minDur, Math.ceil(decoded.duration * 1000) + 120 + 200);
      const src = ctx.createBufferSource();
      src.buffer = decoded;
      activeVoice = src;
      const g = ctx.createGain();
      g.gain.value = Math.max(0, Math.min(1, Number(audioCfg.volume ?? 0.85)));
      if (audioCfg.mechaFilter !== false) {
        const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 260;
        const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3800;
        const peak = ctx.createBiquadFilter(); peak.type = "peaking"; peak.frequency.value = 1650; peak.Q.value = 2.2; peak.gain.value = 5.5;
        src.connect(hp); hp.connect(lp); lp.connect(peak); peak.connect(g); g.connect(ctx.destination);
      } else {
        src.connect(g); g.connect(ctx.destination);
      }
      postHost("media-playing");
      src.onended = () => { activeVoice = null; voiceCompleted = true; checkAllDone(); };
      src.start(ctx.currentTime + 0.12);
    } catch (_) { voiceCompleted = true; checkAllDone(); }
  }

  window.__agyUpdateConfig = (n) => { init = n || init; applyCfg(); };
  window.__agySetPhase = (p) => {
    curPhase = p || "idle";
    applyCfg();
    if (curPhase === "idle") {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      stopVoice();
      if (isVideo) { mediaEl.pause(); mediaEl.currentTime = 0; }
      return;
    }
    if (curPhase === "intro") {
      introStart = performance.now();
      targetTotalMs = Math.max(1600, Number(init.config?.introDurationMs || 3600));
      progressWrap.style.display = "flex";
      progressFill.style.width = "0%";
      pctText.textContent = "0%";
      const audioCfg = init.config?.audio || {};
      const useDefaultVoice = (audioCfg.voiceSource !== "video");
      if (isVideo) {
        videoCompleted = false;
        voiceCompleted = !useDefaultVoice;
        mediaEl.loop = false;
        mediaEl.muted = useDefaultVoice || (audioCfg.voiceEnabled === false);
        mediaEl.volume = Math.max(0, Math.min(1, Number(audioCfg.volume ?? 0.85)));
        mediaEl.currentTime = 0;
        postHost("media-playing");
        mediaEl.onended = () => { videoCompleted = true; checkAllDone(); };
        mediaEl.play().catch(() => { videoCompleted = true; checkAllDone(); });
        if (useDefaultVoice) playVoice();
      } else {
        videoCompleted = true;
        voiceCompleted = false;
        playVoice();
      }
      if (!rafId) rafId = requestAnimationFrame(tickProgress);
    } else if (curPhase === "ambient") {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      stopVoice();
      subBar.classList.remove("show");
      progressWrap.style.display = "none";
      if (isVideo) {
        mediaEl.loop = true;
        mediaEl.muted = true;
        mediaEl.play().catch(() => {});
      }
    }
  };
  applyCfg();
})();
</script>
</body>
</html>`;
}

function importAnimationFile(sourcePath, customName = "") {
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    throw new Error(`找不到文件: ${sourcePath}`);
  }
  const ext = path.extname(sourcePath).toLowerCase();
  const baseName = customName.trim() || path.basename(sourcePath, ext);
  const id = sanitizeId(baseName);
  const destDir = path.join(IMPORTED_THEMES_DIR, id);
  fs.mkdirSync(destDir, { recursive: true });

  const videoExts = [".mp4", ".webm", ".mov"];
  const imgExts = [".gif", ".webp", ".png", ".jpg", ".jpeg", ".svg"];
  let kind = "html";

  if (videoExts.includes(ext)) {
    kind = "video";
    const assetName = `media${ext}`;
    fs.copyFileSync(sourcePath, path.join(destDir, assetName));
    fs.writeFileSync(path.join(destDir, "index.html"), buildMediaWrapperHtml(assetName, "video", baseName), "utf8");
  } else if (imgExts.includes(ext)) {
    kind = "image";
    const assetName = `media${ext}`;
    fs.copyFileSync(sourcePath, path.join(destDir, assetName));
    fs.writeFileSync(path.join(destDir, "index.html"), buildMediaWrapperHtml(assetName, "image", baseName), "utf8");
  } else if (ext === ".html" || ext === ".htm") {
    kind = "html";
    let html = fs.readFileSync(sourcePath, "utf8");
    // Ensure standalone HTML pages work cleanly with __agySetPhase
    if (!html.includes("__agySetPhase")) {
      const shim = `<script>window.__agySetPhase=window.__agySetPhase||function(){};window.__agyUpdateConfig=window.__agyUpdateConfig||function(){};</script>`;
      html = html.includes("</body>") ? html.replace("</body>", () => shim + "</body>") : html + shim;
    }
    fs.writeFileSync(path.join(destDir, "index.html"), html, "utf8");
  } else {
    fs.rmSync(destDir, { recursive: true, force: true });
    throw new Error(`不支持的文件格式: ${ext}`);
  }

  const kindLabel = kind === "video" ? "导入视频" : kind === "image" ? "导入动图/图片" : "导入 HTML 动画";
  const manifest = {
    id,
    name: baseName,
    description: `${kindLabel}（${path.basename(sourcePath)}）`,
    version: "1.0.0",
    entry: "index.html",
    mediaKind: kind,
    imported: true,
  };
  fs.writeFileSync(path.join(destDir, "theme.json"), JSON.stringify(manifest, null, 2), "utf8");

  // Auto-select the newly imported animation
  const cfg = mergeConfig(readConfig(), { theme: id });
  writeConfig(cfg);
  return manifest;
}

function importVoiceFile(sourcePath) {
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    throw new Error(`找不到音频文件: ${sourcePath}`);
  }
  const ext = path.extname(sourcePath).toLowerCase();
  const safeName = `${sanitizeId(path.basename(sourcePath, ext))}${ext}`;
  const destPath = path.join(IMPORTED_VOICES_DIR, safeName);
  fs.copyFileSync(sourcePath, destPath);
  const cfg = mergeConfig(readConfig(), { audio: { customVoicePath: destPath, voiceEnabled: true } });
  writeConfig(cfg);
  return destPath;
}

function deleteImportedTheme(themeId) {
  const targetDir = path.join(IMPORTED_THEMES_DIR, path.basename(themeId));
  if (!fs.existsSync(targetDir)) return false;
  fs.rmSync(targetDir, { recursive: true, force: true });
  const cfg = readConfig();
  if (cfg.theme === themeId) {
    cfg.theme = "cyber-mecha-v1";
    writeConfig(cfg);
  }
  return true;
}

async function getDaemonStatus() {
  const raw = await runPs(
    `$p = Get-Process -Name 'agy-splash-launcher' -ErrorAction SilentlyContinue; ` +
      `$k = Get-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -Name 'AntigravityCyberSplash' -ErrorAction SilentlyContinue; ` +
      `[PSCustomObject]@{ running = ($null -ne $p); pids = @($p | ForEach-Object { $_.Id }); autoStart = ($null -ne $k) } | ConvertTo-Json -Compress`
  );
  try {
    return JSON.parse(raw || '{"running":false,"pids":[],"autoStart":false}');
  } catch {
    return { running: false, pids: [], autoStart: false };
  }
}

async function setAutoStart(enable) {
  if (enable) {
    const escaped = LAUNCHER_EXE.replace(/'/g, "''");
    await runPs(
      `Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -Name 'AntigravityCyberSplash' -Value '"${escaped}" --daemon'`
    );
  } else {
    await runPs(
      `Remove-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -Name 'AntigravityCyberSplash' -ErrorAction SilentlyContinue`
    );
  }
  return getDaemonStatus();
}

function sendControlCommand(action, theme = "") {
  const cmd = { action, theme: theme || "", timestamp: Date.now() };
  fs.writeFileSync(CONTROL_PATH, JSON.stringify(cmd), "utf8");
  return cmd;
}

function launchDaemonDetachedViaScheduler(args) {
  return new Promise((resolve) => {
    const escapedExe = LAUNCHER_EXE.replace(/'/g, "''");
    const escapedCwd = path.dirname(LAUNCHER_EXE).replace(/'/g, "''");
    const argStr = args
      .map((a) => (/\s|"/.test(a) ? `"${String(a).replace(/"/g, '\\"')}"` : String(a)))
      .join(" ")
      .replace(/'/g, "''");

    // Register & run a one-shot interactive scheduled task so Windows Task Scheduler (svchost)
    // owns the daemon process — completely OUTSIDE Antigravity's Job Object!
    const ps = `
      $ErrorActionPreference = 'Stop'
      $svc = New-Object -ComObject Schedule.Service
      $svc.Connect()
      $folder = $svc.GetFolder('\\')
      $td = $svc.NewTask(0)
      $td.Settings.Enabled = $true
      $td.Settings.StopIfGoingOnBatteries = $false
      $td.Settings.DisallowStartIfOnBatteries = $false
      $td.Settings.ExecutionTimeLimit = 'PT0S'
      $td.Settings.MultipleInstances = 2
      $td.Principal.LogonType = 3
      $act = $td.Actions.Create(0)
      $act.Path = '${escapedExe}'
      $act.Arguments = '${argStr}'
      $act.WorkingDirectory = '${escapedCwd}'
      $folder.RegisterTaskDefinition('AntigravityCyberSplashDaemon', $td, 6, $null, $null, 3) | Out-Null
      $folder.GetTask('AntigravityCyberSplashDaemon').Run($null) | Out-Null
      Write-Output 'SCHED_OK'
    `;
    execFile(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps],
      { windowsHide: true, timeout: 10000 },
      (err, stdout, stderr) => {
        if (!err && (stdout || "").includes("SCHED_OK")) {
          resolve({ ok: true, mode: "started-independent-daemon" });
        } else {
          // Fallback to standard detached spawn if Task Scheduler is unavailable
          try {
            const child = spawn(LAUNCHER_EXE, args, {
              cwd: path.dirname(LAUNCHER_EXE),
              detached: true,
              stdio: "ignore",
            });
            child.unref();
            resolve({ ok: true, mode: "started-daemon-fallback", pid: child.pid, note: stderr || err?.message });
          } catch (e) {
            resolve({ ok: false, error: e.message });
          }
        }
      }
    );
  });
}

async function ensureDaemonAndCommand(action, theme = "") {
  if (!fs.existsSync(LAUNCHER_EXE)) {
    return { ok: false, error: `Daemon executable missing: ${LAUNCHER_EXE}` };
  }
  const status = await getDaemonStatus();
  if (status.running) {
    sendControlCommand(action, theme);
    return { ok: true, mode: "signaled-running-daemon", action };
  }
  if (action === "stop-overlay" || action === "exit-daemon") {
    return { ok: true, mode: "daemon-not-running", action };
  }
  const args = ["--data-dir", DATA_DIR];
  if (action === "play-intro") args.push("--play-now");
  if (theme) args.push("--theme", theme);

  const launchRes = await launchDaemonDetachedViaScheduler(args);
  if (action === "start-ambient") {
    setTimeout(() => sendControlCommand("start-ambient", theme), 900);
  }
  return { ...launchRes, action };
}

async function buildFullState() {
  const config = readConfig();
  const themes = listThemes();
  const voices = listVoices();
  const daemon = await getDaemonStatus();
  return {
    config,
    configPath: CONFIG_PATH,
    launcherExists: fs.existsSync(LAUNCHER_EXE),
    launcherExe: LAUNCHER_EXE,
    themes,
    voices,
    daemon,
  };
}

const server = new Server(
  { name: "antigravity-splash", version: "2.1.0" },
  { capabilities: { tools: {}, resources: {} } }
);

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: APP_URI,
      name: "Cyber Splash Control Panel",
      description: "Live cyberpunk boot animation, custom animation importer, and boot voice controller.",
      mimeType: "text/html;profile=mcp-app",
      _meta: { ui: { prefersBorder: false } },
    },
  ],
}));

server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
  if (req.params.uri !== APP_URI) throw new Error(`Unknown resource: ${req.params.uri}`);
  const html = fs.existsSync(UI_HTML_PATH)
    ? fs.readFileSync(UI_HTML_PATH, "utf8")
    : "<html><body><h3>UI bundle missing. Run npm run build:ui</h3></body></html>";
  return {
    contents: [{ uri: APP_URI, mimeType: "text/html;profile=mcp-app", text: html }],
  };
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "open_splash_panel",
      title: "Cyber Splash Control",
      description: "Open the Antigravity Cyber Splash animation & importer control panel.",
      inputSchema: { type: "object", properties: {} },
      _meta: {
        ui: { resourceUri: APP_URI },
        "com.google.antigravity/ui": {
          entrypoints: [
            { type: "aux_pane", title: "Cyber Splash" },
            { type: "global", title: "Cyber Splash" },
          ],
        },
      },
    },
    {
      name: "get_splash_status",
      title: "Get Splash Status",
      description: "Read current splash config, built-in and imported themes, voices, and daemon status.",
      inputSchema: { type: "object", properties: {} },
      _meta: { ui: { visibility: ["model", "app"] } },
    },
    {
      name: "update_splash_config",
      title: "Update Splash Config",
      description: "Update active animation theme, intro/overlay toggles, duration, subtitle, colors, and audio settings.",
      inputSchema: {
        type: "object",
        properties: {
          enabled: { type: "boolean" },
          theme: { type: "string" },
          playIntroOnLaunch: { type: "boolean" },
          keepAmbientLoop: { type: "boolean" },
          ambientOpacity: { type: "number" },
          introDurationMs: { type: "number" },
          tagline: { type: "string" },
          subtitle: { type: "string" },
          accentColor: { type: "string" },
          secondaryColor: { type: "string" },
          audio: {
            type: "object",
            properties: {
              sfxEnabled: { type: "boolean" },
              voiceEnabled: { type: "boolean" },
              voiceSource: { type: "string", enum: ["video", "voice"] },
              voicePreset: { type: "string" },
              customVoicePath: { type: "string" },
              mechaFilter: { type: "boolean" },
              volume: { type: "number" },
            },
          },
        },
      },
      _meta: { ui: { visibility: ["model", "app"] } },
    },
    {
      name: "import_animation",
      title: "Import Custom Boot Animation",
      description: "Open a native Windows file picker (or use filePath) to import any .mp4/.webm/.mov/.gif/.webp/.png/.jpg/.svg/.html as a switchable boot animation.",
      inputSchema: {
        type: "object",
        properties: {
          filePath: { type: "string", description: "Optional local file path. If omitted, opens Windows file picker dialog." },
          name: { type: "string", description: "Optional display name for the imported animation." },
        },
      },
      _meta: { ui: { visibility: ["model", "app"] } },
    },
    {
      name: "import_voice",
      title: "Import Custom Boot Voice",
      description: "Open a native Windows file picker (or use filePath) to import a custom .wav/.mp3/.ogg/.m4a boot voice.",
      inputSchema: {
        type: "object",
        properties: {
          filePath: { type: "string", description: "Optional local audio file path." },
        },
      },
      _meta: { ui: { visibility: ["model", "app"] } },
    },
    {
      name: "delete_imported_theme",
      title: "Delete Imported Animation",
      description: "Delete a user-imported custom animation theme by its theme ID.",
      inputSchema: {
        type: "object",
        required: ["themeId"],
        properties: {
          themeId: { type: "string" },
        },
      },
      _meta: { ui: { visibility: ["model", "app"] } },
    },
    {
      name: "preview_splash",
      title: "Play Splash Overlay Now",
      description: "Play the selected boot animation directly over the Antigravity window right now, or control daemon state.",
      inputSchema: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["play-intro", "start-ambient", "stop-overlay", "start-daemon", "exit-daemon"] },
          theme: { type: "string" },
        },
      },
      _meta: { ui: { visibility: ["model", "app"] } },
    },
    {
      name: "manage_shortcut",
      title: "Manage Auto-Start & Uninstall",
      description: "Enable/disable automatic startup of the Cyber Splash tray daemon, or cleanly uninstall the plugin.",
      inputSchema: {
        type: "object",
        required: ["action"],
        properties: {
          action: { type: "string", enum: ["enable-autostart", "disable-autostart", "uninstall", "status"] },
          keepUserData: { type: "boolean", description: "When uninstalling, keep imported animations and config if true." },
        },
      },
      _meta: { ui: { visibility: ["model", "app"] } },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const name = req.params.name;
  const args = req.params.arguments || {};

  if (name === "open_splash_panel" || name === "get_splash_status") {
    const state = await buildFullState();
    return { content: [{ type: "text", text: JSON.stringify(state, null, 2) }], structuredContent: state };
  }

  if (name === "update_splash_config") {
    const updated = writeConfig(mergeConfig(readConfig(), args));
    const state = await buildFullState();
    return {
      content: [{ type: "text", text: `Updated splash config: theme=${updated.theme}, keepAmbientLoop=${updated.keepAmbientLoop}` }],
      structuredContent: state,
    };
  }

  if (name === "import_animation") {
    let targetPath = (args.filePath || "").trim();
    if (!targetPath) {
      const picked = await runNativeFilePicker("animation");
      if (picked.cancelled || !picked.path) {
        const state = await buildFullState();
        return {
          content: [{ type: "text", text: "Import cancelled." }],
          structuredContent: { cancelled: true, state },
        };
      }
      targetPath = picked.path;
    }
    const imported = importAnimationFile(targetPath, args.name || "");
    const state = await buildFullState();
    return {
      content: [{ type: "text", text: `Imported animation: ${imported.name} (${imported.id})` }],
      structuredContent: { imported, state },
    };
  }

  if (name === "import_voice") {
    let targetPath = (args.filePath || "").trim();
    if (!targetPath) {
      const picked = await runNativeFilePicker("voice");
      if (picked.cancelled || !picked.path) {
        const state = await buildFullState();
        return {
          content: [{ type: "text", text: "Voice import cancelled." }],
          structuredContent: { cancelled: true, state },
        };
      }
      targetPath = picked.path;
    }
    const savedPath = importVoiceFile(targetPath);
    const state = await buildFullState();
    return {
      content: [{ type: "text", text: `Imported custom voice: ${savedPath}` }],
      structuredContent: { savedPath, state },
    };
  }

  if (name === "delete_imported_theme") {
    const ok = deleteImportedTheme(args.themeId);
    const state = await buildFullState();
    return {
      content: [{ type: "text", text: ok ? `Deleted theme ${args.themeId}` : `Theme not found: ${args.themeId}` }],
      structuredContent: { deleted: ok, state },
    };
  }

  if (name === "preview_splash") {
    const action = args.action || "play-intro";
    const res = await ensureDaemonAndCommand(action, args.theme || "");
    const state = await buildFullState();
    return {
      content: [{ type: "text", text: JSON.stringify(res) }],
      structuredContent: { actionResult: res, state },
    };
  }

  if (name === "manage_shortcut") {
    if (args.action === "enable-autostart") await setAutoStart(true);
    else if (args.action === "disable-autostart") await setAutoStart(false);
    else if (args.action === "uninstall") {
      const uninstallSrc = path.join(PLUGIN_ROOT, "scripts", "uninstall.ps1");
      const tempCopy = path.join(process.env.TEMP || "C:\\Windows\\Temp", "agy-splash-uninstall.ps1");
      if (fs.existsSync(uninstallSrc)) {
        fs.copyFileSync(uninstallSrc, tempCopy);
        const psArgs = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", tempCopy, "-Force"];
        if (args.keepUserData) psArgs.push("-KeepUserData");
        const child = spawn("powershell.exe", psArgs, {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        });
        child.unref();
        return {
          content: [{ type: "text", text: "Uninstall script launched: daemon stopped, auto-start cleared, and plugin directory scheduled for clean removal." }],
          structuredContent: { uninstalled: true },
        };
      }
      return {
        content: [{ type: "text", text: "uninstall.ps1 not found." }],
        structuredContent: { uninstalled: false, error: "uninstall.ps1 not found" },
      };
    }
    const state = await buildFullState();
    return { content: [{ type: "text", text: JSON.stringify(state.daemon) }], structuredContent: state };
  }

  throw new Error(`Unknown tool: ${name}`);
});

const transport = new StdioServerTransport();
await server.connect(transport);
