import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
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
const VOICE_PROFILES_DIR = path.join(DATA_DIR, "voice_profiles");
const LOCAL_CLONER_VENV = path.join(
  process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Local"),
  "AgySplashLauncher",
  "cloner-venv"
);
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(IMPORTED_THEMES_DIR, { recursive: true });
fs.mkdirSync(IMPORTED_VOICES_DIR, { recursive: true });
fs.mkdirSync(VOICE_PROFILES_DIR, { recursive: true });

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
  randomOnLaunch: false,
  lowMemoryIdle: false,
  mediaFit: "cover",
  ambientOpacity: 0.22,
  introDurationMs: 3600,
  tagline: "ANTIGRAVITY // NEURAL CORE",
  subtitle: "Antigravity neural core online. Gravity dampeners engaged.",
  accentColor: "#00f0ff",
  secondaryColor: "#ff2a6d",
  customIntroVideo: "",
  customLoopVideo: "",
  quietHours: {
    enabled: false,
    start: "23:00",
    end: "08:00",
  },
  audio: {
    sfxEnabled: true,
    voiceEnabled: true,
    voiceSource: "voice",
    voicePreset: "cyber-zh",
    customVoicePath: "",
    mechaFilter: true,
    volume: 0.85,
  },
  voiceClone: {
    provider: "siliconflow", // "siliconflow" | "fish-audio" | "local-f5tts" | "local-gptsovits"
    apiKey: "",
    baseUrl: "",
    activeProfileId: "",
    localApiUrl: "http://127.0.0.1:9880/tts",
  },
};

function mergeConfig(base, patch) {
  if (!patch || typeof patch !== "object") return base;
  const out = { ...base, ...patch };
  out.audio = { ...(base.audio || {}), ...(patch.audio || {}) };
  out.quietHours = { ...(base.quietHours || {}), ...(patch.quietHours || {}) };
  out.voiceClone = { ...(base.voiceClone || {}), ...(patch.voiceClone || {}) };
  return out;
}

function readConfig() {
  let base = structuredClone(DEFAULT_CONFIG);
  try {
    if (fs.existsSync(DEFAULT_CONFIG_PATH)) {
      base = mergeConfig(base, JSON.parse(fs.readFileSync(DEFAULT_CONFIG_PATH, "utf8").replace(/^\uFEFF/, "")));
    }
  } catch {}
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      base = mergeConfig(base, JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8").replace(/^\uFEFF/, "")));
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
    "cyber-zh": "中文 · 反重力核心上线（内置）",
    "tactical-zh": "中文 · 系统自检通过（内置）",
    "cyber-en": "English · Neural Core Online（内置）",
    "tactical-en": "English · Boot Sequence Complete（内置）",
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

function runPs(cmd, timeout = 12000) {
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", cmd],
      { windowsHide: true, timeout },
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

async function synthesizeSapiFallback(text, voiceName, outWavPath) {
  const isZh = /^zh-/i.test(voiceName) || /[\u4e00-\u9fa5]/.test(text);
  const preferred = isZh ? "Huihui" : "Zira";
  const textB64 = Buffer.from(text, "utf8").toString("base64");
  const outB64 = Buffer.from(outWavPath, "utf8").toString("base64");
  const ps = `
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.Speech
    $txt = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${textB64}'))
    $out = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${outB64}'))
    $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
    try {
      $match = $synth.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Name -like '*${preferred}*' } | Select-Object -First 1
      if ($match) { $synth.SelectVoice($match.VoiceInfo.Name) }
      $synth.Rate = 1
      $synth.Volume = 100
      $synth.SetOutputToWaveFile($out)
      $synth.Speak($txt)
      $synth.SetOutputToNull()
      Write-Output 'SAPI_OK'
    } finally { $synth.Dispose() }
  `;
  const res = await runPs(ps, 15000);
  if (!res.includes("SAPI_OK") || !fs.existsSync(outWavPath)) {
    throw new Error("Windows SAPI synthesis failed");
  }
  return outWavPath;
}

async function generateNeuralVoice(text, voice = "zh-CN-YunxiNeural", rate = "+0%") {
  const cleanText = String(text || "").trim();
  if (!cleanText) throw new Error("请输入要合成的开机台词文本");

  const stamp = Date.now().toString(36);
  const mp3Out = path.join(IMPORTED_VOICES_DIR, `neural-${stamp}.mp3`);
  const wavFallback = path.join(IMPORTED_VOICES_DIR, `sapi-${stamp}.wav`);

  try {
    const tts = new MsEdgeTTS();
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(cleanText, { rate: rate || "+0%" });
    await new Promise((resolve, reject) => {
      const chunks = [];
      const timer = setTimeout(() => reject(new Error("Edge Neural TTS timeout")), 15000);
      audioStream.on("data", (c) => chunks.push(Buffer.from(c)));
      audioStream.on("end", () => {
        clearTimeout(timer);
        const buf = Buffer.concat(chunks);
        if (buf.length < 256) return reject(new Error("Empty audio stream"));
        fs.writeFileSync(mp3Out, buf);
        resolve();
      });
      audioStream.on("error", (e) => {
        clearTimeout(timer);
        reject(e);
      });
    });

    const cfg = mergeConfig(readConfig(), {
      audio: { customVoicePath: mp3Out, voiceEnabled: true, voiceSource: "voice" },
    });
    writeConfig(cfg);
    return { engine: "edge-neural", voice, savedPath: mp3Out };
  } catch (edgeErr) {
    // Graceful offline fallback to Windows local SAPI
    await synthesizeSapiFallback(cleanText, voice, wavFallback);
    const cfg = mergeConfig(readConfig(), {
      audio: { customVoicePath: wavFallback, voiceEnabled: true, voiceSource: "voice" },
    });
    writeConfig(cfg);
    return {
      engine: "windows-sapi-fallback",
      voice,
      savedPath: wavFallback,
      note: edgeErr?.message || "Edge TTS unreachable, used local SAPI fallback",
    };
  }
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
  let activeHtmlAudio = null;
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
    try { if (activeHtmlAudio) { activeHtmlAudio.pause(); activeHtmlAudio.src = ""; activeHtmlAudio = null; } } catch (_) {}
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
    mediaEl.style.objectFit = (cfg.mediaFit === "contain") ? "contain" : "cover";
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

  async function playVoiceUrl(url, audioCfg) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      try {
        const ctx = new AC();
        activeAudioCtx = ctx;
        if (ctx.state === "suspended") await ctx.resume();
        const resp = await fetch(url);
        if (!resp.ok) throw new Error("HTTP " + resp.status);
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
        src.start(ctx.currentTime + 0.1);
        return true;
      } catch (e) {
        postHost("err:webaudio:" + (e?.message || e));
      }
    }
    // Fallback to HTMLAudioElement (handles all codecs like mp3/m4a reliably)
    return new Promise((resolve) => {
      try {
        const el = new Audio(url);
        activeHtmlAudio = el;
        el.volume = Math.max(0, Math.min(1, Number(audioCfg.volume ?? 0.85)));
        el.onloadedmetadata = () => {
          if (el.duration > 0 && isFinite(el.duration)) {
            const minDur = Math.max(1600, Number(init.config?.introDurationMs || 3600));
            targetTotalMs = Math.max(minDur, Math.ceil(el.duration * 1000) + 250);
          }
        };
        el.onended = () => { activeHtmlAudio = null; voiceCompleted = true; checkAllDone(); };
        el.onerror = () => { activeHtmlAudio = null; resolve(false); };
        postHost("media-playing");
        el.play().then(() => resolve(true)).catch((err) => {
          postHost("err:htmlaudio:" + (err?.message || err));
          resolve(false);
        });
      } catch (_) { resolve(false); }
    });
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
    const builtinUrl = (init.audioBaseUrl || "https://audio.local/") + (audioCfg.voicePreset || "cyber-zh") + ".wav";
    let ok = false;
    if (init.customVoiceUrl) {
      ok = await playVoiceUrl(init.customVoiceUrl, audioCfg);
    }
    if (!ok) {
      ok = await playVoiceUrl(builtinUrl, audioCfg);
    }
    if (!ok) {
      voiceCompleted = true;
      checkAllDone();
    }
  }

  window.__agyUpdateConfig = (n) => { init = n || init; applyCfg(); };
  window.__agySetPhase = (p) => {
    curPhase = p || "idle";
    applyCfg();
    if (curPhase === "idle") {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      stopAllAudio();
      if (isVideo) { mediaEl.currentTime = 0; }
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

// 每次导入使用带内容哈希的唯一文件名，避免 WebView2 按相同 URL (splash.local/media.mp4) 命中旧缓存而播放旧动画
function copyUniqueMediaAsset(sourcePath, destDir, ext) {
  const hash = crypto.createHash("sha256").update(fs.readFileSync(sourcePath)).digest("hex").slice(0, 10);
  const assetName = `media-${hash}-${Date.now().toString(36)}${ext}`;
  for (const f of fs.readdirSync(destDir)) {
    if (/^media[-.]/i.test(f)) {
      try { fs.rmSync(path.join(destDir, f), { force: true }); } catch {}
    }
  }
  fs.copyFileSync(sourcePath, path.join(destDir, assetName));
  return assetName;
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
    const assetName = copyUniqueMediaAsset(sourcePath, destDir, ext);
    fs.writeFileSync(path.join(destDir, "index.html"), buildMediaWrapperHtml(assetName, "video", baseName), "utf8");
  } else if (imgExts.includes(ext)) {
    kind = "image";
    const assetName = copyUniqueMediaAsset(sourcePath, destDir, ext);
    fs.writeFileSync(path.join(destDir, "index.html"), buildMediaWrapperHtml(assetName, "image", baseName), "utf8");
  } else if (ext === ".html" || ext === ".htm") {
    kind = "html";
    let html = fs.readFileSync(sourcePath, "utf8");
    if (!html.includes("__agySetPhase")) {
      const shim = `<script>window.__agySetPhase=window.__agySetPhase||function(){};window.__agyUpdateConfig=window.__agyUpdateConfig||function(){};window.__agyStopAudio=window.__agyStopAudio||function(){};</script>`;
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
    version: "1.1.0",
    entry: "index.html",
    mediaKind: kind,
    imported: true,
  };
  fs.writeFileSync(path.join(destDir, "theme.json"), JSON.stringify(manifest, null, 2), "utf8");

  const cfg = mergeConfig(readConfig(), { theme: id });
  writeConfig(cfg);
  return manifest;
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function isInsideDir(filePath, dirPath) {
  const rel = path.relative(path.resolve(dirPath), path.resolve(filePath));
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function importVoiceFile(sourcePath) {
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    throw new Error(`找不到音频文件: ${sourcePath}`);
  }
  const resolvedSrc = path.resolve(sourcePath);
  const ext = path.extname(resolvedSrc).toLowerCase();
  let destPath = resolvedSrc;

  // 1. If user picked a file already inside imported_voices, reuse it directly without duplicating
  if (!isInsideDir(resolvedSrc, IMPORTED_VOICES_DIR)) {
    const srcStat = fs.statSync(resolvedSrc);
    const srcHash = sha256File(resolvedSrc);
    let existingMatch = "";

    // 2. Deduplicate by size + SHA-256 if identical audio was already imported
    for (const entry of fs.readdirSync(IMPORTED_VOICES_DIR, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (path.extname(entry.name).toLowerCase() !== ext) continue;
      const candidate = path.join(IMPORTED_VOICES_DIR, entry.name);
      try {
        if (fs.statSync(candidate).size === srcStat.size && sha256File(candidate) === srcHash) {
          existingMatch = candidate;
          break;
        }
      } catch {}
    }

    if (existingMatch) {
      destPath = existingMatch;
    } else {
      const rawBase = path
        .basename(resolvedSrc, ext)
        .replace(/^(custom-)+/i, "")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || "voice";
      let candidate = path.join(IMPORTED_VOICES_DIR, `${rawBase}${ext}`);
      if (fs.existsSync(candidate)) {
        candidate = path.join(IMPORTED_VOICES_DIR, `${rawBase}-${srcHash.slice(0, 6)}${ext}`);
      }
      fs.copyFileSync(resolvedSrc, candidate);
      destPath = candidate;
    }
  }

  const cfg = mergeConfig(readConfig(), { audio: { customVoicePath: destPath, voiceEnabled: true, voiceSource: "voice" } });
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

// ===== Voice Profile Library & Zero-Shot Voice Cloning Studio =====

function getLocalF5TtsCli() {
  const venvCli = path.join(LOCAL_CLONER_VENV, "Scripts", "f5-tts_infer-cli.exe");
  if (fs.existsSync(venvCli)) return venvCli;
  return "";
}

function listVoiceProfiles() {
  if (!fs.existsSync(VOICE_PROFILES_DIR)) return [];
  return fs
    .readdirSync(VOICE_PROFILES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const pPath = path.join(VOICE_PROFILES_DIR, d.name, "profile.json");
      if (!fs.existsSync(pPath)) return null;
      try {
        const meta = JSON.parse(fs.readFileSync(pPath, "utf8"));
        if (!meta.refAudioPath || !fs.existsSync(meta.refAudioPath)) return null;
        return meta;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function learnVoiceProfile(sourcePath, displayName = "", refText = "") {
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    throw new Error(`找不到参考语音文件: ${sourcePath}`);
  }
  const ext = path.extname(sourcePath).toLowerCase() || ".wav";
  const allowed = [".wav", ".mp3", ".ogg", ".m4a", ".flac"];
  if (!allowed.includes(ext)) {
    throw new Error(`不支持的音频格式: ${ext}（支持 .wav/.mp3/.ogg/.m4a/.flac）`);
  }
  const name = (displayName || "").trim() || path.basename(sourcePath, ext);
  const id = `vp-${sanitizeId(name).replace(/^custom-/, "")}`;
  const dir = path.join(VOICE_PROFILES_DIR, id);
  fs.mkdirSync(dir, { recursive: true });
  const destAudio = path.join(dir, `ref${ext}`);
  fs.copyFileSync(sourcePath, destAudio);

  const profile = {
    id,
    name,
    refAudioPath: destAudio,
    originalFile: path.basename(sourcePath),
    refText: (refText || "").trim(),
    siliconflowUri: "",
    createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, "profile.json"), JSON.stringify(profile, null, 2), "utf8");

  const cfg = mergeConfig(readConfig(), { voiceClone: { activeProfileId: id } });
  writeConfig(cfg);
  return profile;
}

function updateVoiceProfileMeta(profileId, patch) {
  const dir = path.join(VOICE_PROFILES_DIR, path.basename(profileId));
  const pPath = path.join(dir, "profile.json");
  if (!fs.existsSync(pPath)) throw new Error(`未找到音色档案: ${profileId}`);
  const cur = JSON.parse(fs.readFileSync(pPath, "utf8"));
  const next = { ...cur, ...patch };
  fs.writeFileSync(pPath, JSON.stringify(next, null, 2), "utf8");
  return next;
}

function deleteVoiceProfile(profileId) {
  const dir = path.join(VOICE_PROFILES_DIR, path.basename(profileId));
  if (!fs.existsSync(dir)) return false;
  fs.rmSync(dir, { recursive: true, force: true });
  const cfg = readConfig();
  if (cfg.voiceClone?.activeProfileId === profileId) {
    cfg.voiceClone.activeProfileId = "";
    writeConfig(cfg);
  }
  return true;
}

function guessAudioMime(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".wav") return "audio/wav";
  if (ext === ".ogg") return "audio/ogg";
  if (ext === ".m4a") return "audio/mp4";
  if (ext === ".flac") return "audio/flac";
  return "audio/mpeg";
}

async function cloneVoiceWithSiliconFlow(profile, text, vcCfg) {
  const apiKey = (vcCfg.apiKey || "").trim();
  if (!apiKey) throw new Error("请先填写 SiliconFlow (硅基流动) API Key，或切换为本地 GPU (F5-TTS) 引擎");
  const baseUrl = (vcCfg.baseUrl || "https://api.siliconflow.cn").replace(/\/+$/, "");
  const model = "FunAudioLLM/CosyVoice2-0.5B";

  let voiceUri = profile.siliconflowUri || "";
  if (!voiceUri) {
    if (!profile.refText) {
      throw new Error("硅基流动 CosyVoice2 首次学习音色需要填写「参考语音里说的原文」以准确对齐音色");
    }
    const audioBytes = fs.readFileSync(profile.refAudioPath);
    const form = new FormData();
    form.append("file", new Blob([audioBytes], { type: guessAudioMime(profile.refAudioPath) }), path.basename(profile.refAudioPath));
    form.append("model", model);
    form.append("customName", profile.id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48));
    form.append("text", profile.refText);

    const upResp = await fetch(`${baseUrl}/v1/uploads/audio/voice`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
    if (!upResp.ok) {
      const errTxt = await upResp.text();
      throw new Error(`硅基流动上传音色失败 (${upResp.status}): ${errTxt.slice(0, 240)}`);
    }
    const upJson = await upResp.json();
    voiceUri = upJson.uri || upJson.voice || "";
    if (!voiceUri) throw new Error("硅基流动未返回有效音色 URI");
    updateVoiceProfileMeta(profile.id, { siliconflowUri: voiceUri });
  }

  const spResp = await fetch(`${baseUrl}/v1/audio/speech`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: text,
      voice: voiceUri,
      response_format: "mp3",
      sample_rate: 32000,
    }),
  });
  if (!spResp.ok) {
    const errTxt = await spResp.text();
    throw new Error(`硅基流动合成语音失败 (${spResp.status}): ${errTxt.slice(0, 240)}`);
  }
  const buf = Buffer.from(await spResp.arrayBuffer());
  const outPath = path.join(IMPORTED_VOICES_DIR, `clone-sf-${Date.now().toString(36)}.mp3`);
  fs.writeFileSync(outPath, buf);
  return { engine: "siliconflow-cosyvoice2", savedPath: outPath };
}

async function cloneVoiceWithFishAudio(profile, text, vcCfg) {
  const apiKey = (vcCfg.apiKey || "").trim();
  if (!apiKey) throw new Error("请先填写 Fish Audio API Key");
  const baseUrl = (vcCfg.baseUrl || "https://api.fish.audio").replace(/\/+$/, "");
  const refB64 = fs.readFileSync(profile.refAudioPath).toString("base64");

  const resp = await fetch(`${baseUrl}/v1/tts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text,
      format: "mp3",
      references: [{ audio: refB64, text: profile.refText || "" }],
    }),
  });
  if (!resp.ok) {
    const errTxt = await resp.text();
    throw new Error(`Fish Audio 克隆失败 (${resp.status}): ${errTxt.slice(0, 240)}`);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  const outPath = path.join(IMPORTED_VOICES_DIR, `clone-fish-${Date.now().toString(36)}.mp3`);
  fs.writeFileSync(outPath, buf);
  return { engine: "fish-audio", savedPath: outPath };
}

async function cloneVoiceWithLocalF5Tts(profile, text) {
  const cli = getLocalF5TtsCli();
  if (!cli) {
    throw new Error(
      "本地 F5-TTS 尚未安装。请先运行一次 scripts\\setup-local-cloner.ps1（将在隔离环境安装 PyTorch CUDA + F5-TTS），或切换为硅基流动 / Fish Audio 云端引擎。"
    );
  }
  const outName = `clone-f5-${Date.now().toString(36)}.wav`;
  const outPath = path.join(IMPORTED_VOICES_DIR, outName);
  const args = [
    "--model", "F5TTS_v1_Base",
    "--ref_audio", profile.refAudioPath,
    "--ref_text", profile.refText || "",
    "--gen_text", text,
    "--output_dir", IMPORTED_VOICES_DIR,
    "--output_file", outName,
  ];
  await new Promise((resolve, reject) => {
    execFile(cli, args, { windowsHide: true, timeout: 180000 }, (err, stdout, stderr) => {
      if (err) reject(new Error(`本地 F5-TTS 推理失败: ${(stderr || err.message).slice(0, 300)}`));
      else resolve(stdout);
    });
  });
  if (!fs.existsSync(outPath)) throw new Error("本地 F5-TTS 未生成输出音频文件");
  return { engine: "local-f5tts-gpu", savedPath: outPath };
}

async function cloneVoiceWithLocalGptSovits(profile, text, vcCfg) {
  const apiUrl = (vcCfg.localApiUrl || "http://127.0.0.1:9880/tts").trim();
  const isZh = /[\u4e00-\u9fa5]/.test(text);
  const isRefZh = /[\u4e00-\u9fa5]/.test(profile.refText || text);
  const resp = await fetch(apiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      text_lang: isZh ? "zh" : "en",
      ref_audio_path: profile.refAudioPath,
      prompt_text: profile.refText || "",
      prompt_lang: isRefZh ? "zh" : "en",
      media_type: "wav",
    }),
  });
  if (!resp.ok) {
    const errTxt = await resp.text();
    throw new Error(`本地 GPT-SoVITS API 调用失败 (${resp.status}): ${errTxt.slice(0, 240)}`);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  const outPath = path.join(IMPORTED_VOICES_DIR, `clone-gsv-${Date.now().toString(36)}.wav`);
  fs.writeFileSync(outPath, buf);
  return { engine: "local-gptsovits", savedPath: outPath };
}

async function cloneVoiceSpeech(profileId, text, providerOverride = "") {
  const cleanText = String(text || "").trim();
  if (!cleanText) throw new Error("请输入要生成的开机台词文本");

  const cfg = readConfig();
  const vcCfg = cfg.voiceClone || {};
  const targetProfileId = profileId || vcCfg.activeProfileId;
  const profiles = listVoiceProfiles();
  const profile = profiles.find((p) => p.id === targetProfileId);
  if (!profile) throw new Error("请先上传并学习一段参考语音，再点击生成");

  const provider = providerOverride || vcCfg.provider || "siliconflow";
  let result;
  if (provider === "siliconflow") {
    result = await cloneVoiceWithSiliconFlow(profile, cleanText, vcCfg);
  } else if (provider === "fish-audio") {
    result = await cloneVoiceWithFishAudio(profile, cleanText, vcCfg);
  } else if (provider === "local-f5tts") {
    result = await cloneVoiceWithLocalF5Tts(profile, cleanText);
  } else if (provider === "local-gptsovits") {
    result = await cloneVoiceWithLocalGptSovits(profile, cleanText, vcCfg);
  } else {
    throw new Error(`未知的声音克隆引擎: ${provider}`);
  }

  const nextCfg = mergeConfig(readConfig(), {
    audio: { customVoicePath: result.savedPath, voiceEnabled: true, voiceSource: "voice" },
    voiceClone: { activeProfileId: profile.id, provider },
  });
  writeConfig(nextCfg);
  return { ...result, profileName: profile.name, profileId: profile.id };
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
  const voiceProfiles = listVoiceProfiles();
  const daemon = await getDaemonStatus();
  return {
    config,
    configPath: CONFIG_PATH,
    launcherExists: fs.existsSync(LAUNCHER_EXE),
    launcherExe: LAUNCHER_EXE,
    themes,
    voices,
    voiceProfiles,
    localClonerReady: Boolean(getLocalF5TtsCli()),
    localClonerScript: path.join(PLUGIN_ROOT, "scripts", "setup-local-cloner.ps1"),
    daemon,
  };
}

const server = new Server(
  { name: "antigravity-splash", version: "1.2.0" },
  { capabilities: { tools: {}, resources: {} } }
);

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: APP_URI,
      name: "Cyber Splash Control Panel",
      description: "Live cyberpunk boot animation, Edge Neural TTS voice generator, and custom animation importer.",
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
      description: "Open the Antigravity Cyber Splash animation, Edge Neural TTS, and importer control panel.",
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
      description: "Update active theme, randomOnLaunch, lowMemoryIdle, mediaFit, quietHours, duration, subtitle, colors, and audio settings.",
      inputSchema: {
        type: "object",
        properties: {
          enabled: { type: "boolean" },
          theme: { type: "string" },
          playIntroOnLaunch: { type: "boolean" },
          keepAmbientLoop: { type: "boolean" },
          randomOnLaunch: { type: "boolean" },
          lowMemoryIdle: { type: "boolean" },
          mediaFit: { type: "string", enum: ["cover", "contain"] },
          ambientOpacity: { type: "number" },
          introDurationMs: { type: "number" },
          tagline: { type: "string" },
          subtitle: { type: "string" },
          accentColor: { type: "string" },
          secondaryColor: { type: "string" },
          quietHours: {
            type: "object",
            properties: {
              enabled: { type: "boolean" },
              start: { type: "string" },
              end: { type: "string" },
            },
          },
          audio: {
            type: "object",
            properties: {
              sfxEnabled: { type: "boolean" },
              voiceEnabled: { type: "boolean" },
              voiceSource: { type: "string", enum: ["voice", "video"] },
              voicePreset: { type: "string" },
              customVoicePath: { type: "string" },
              mechaFilter: { type: "boolean" },
              volume: { type: "number" },
            },
          },
          voiceClone: {
            type: "object",
            properties: {
              provider: { type: "string", enum: ["siliconflow", "fish-audio", "local-f5tts", "local-gptsovits"] },
              apiKey: { type: "string" },
              baseUrl: { type: "string" },
              activeProfileId: { type: "string" },
              localApiUrl: { type: "string" },
            },
          },
        },
      },
      _meta: { ui: { visibility: ["model", "app"] } },
    },
    {
      name: "learn_voice_profile",
      title: "Learn Reference Voice Profile",
      description: "Import a 3-15s reference voice sample (via native Windows file picker or filePath) and save it as a reusable cloned voice profile.",
      inputSchema: {
        type: "object",
        properties: {
          filePath: { type: "string", description: "Optional path to reference audio (.wav/.mp3/.ogg/.m4a/.flac). Opens file picker if omitted." },
          name: { type: "string", description: "Display name for the learned voice profile (e.g. '凯瑟琳', 'Jarvis')." },
          refText: { type: "string", description: "Transcript of what is spoken in the reference voice sample." },
        },
      },
      _meta: { ui: { visibility: ["model", "app"] } },
    },
    {
      name: "delete_voice_profile",
      title: "Delete Learned Voice Profile",
      description: "Remove a saved reference voice profile by profileId.",
      inputSchema: {
        type: "object",
        required: ["profileId"],
        properties: {
          profileId: { type: "string" },
        },
      },
      _meta: { ui: { visibility: ["model", "app"] } },
    },
    {
      name: "clone_voice_speech",
      title: "Clone Voice from Learned Profile",
      description: "Synthesize custom boot speech text in the voice of a learned reference profile using SiliconFlow CosyVoice2, Fish Audio, Local F5-TTS GPU, or Local GPT-SoVITS.",
      inputSchema: {
        type: "object",
        required: ["text"],
        properties: {
          text: { type: "string", description: "Target boot voice line to synthesize in the cloned voice." },
          profileId: { type: "string", description: "ID of the learned voice profile (defaults to activeProfileId)." },
          provider: { type: "string", enum: ["siliconflow", "fish-audio", "local-f5tts", "local-gptsovits"] },
        },
      },
      _meta: { ui: { visibility: ["model", "app"] } },
    },
    {
      name: "generate_neural_voice",
      title: "Generate AI Boot Voice (Edge Neural TTS)",
      description: "Synthesize custom boot voice text using Microsoft Edge Neural TTS (with automatic Windows SAPI fallback) and set it active.",
      inputSchema: {
        type: "object",
        required: ["text"],
        properties: {
          text: { type: "string", description: "Custom Chinese or English boot voice line." },
          voice: {
            type: "string",
            description: "Neural voice ID, e.g. zh-CN-YunxiNeural, zh-CN-XiaoxiaoNeural, zh-CN-YunjianNeural, en-US-GuyNeural, en-US-AriaNeural.",
          },
          rate: { type: "string", description: "Speech rate offset, e.g. '+0%', '+12%', '-10%'." },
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
          filePath: { type: "string", description: "Optional local file path." },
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
      content: [{ type: "text", text: `Updated splash config: theme=${updated.theme}, random=${updated.randomOnLaunch}, mediaFit=${updated.mediaFit}` }],
      structuredContent: state,
    };
  }

  if (name === "generate_neural_voice") {
    const res = await generateNeuralVoice(args.text, args.voice || "zh-CN-YunxiNeural", args.rate || "+0%");
    const state = await buildFullState();
    return {
      content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
      structuredContent: { generated: res, state },
    };
  }

  if (name === "learn_voice_profile") {
    let targetPath = (args.filePath || "").trim();
    if (!targetPath) {
      const picked = await runNativeFilePicker("voice");
      if (picked.cancelled || !picked.path) {
        const state = await buildFullState();
        return { content: [{ type: "text", text: "Voice learning cancelled." }], structuredContent: { cancelled: true, state } };
      }
      targetPath = picked.path;
    }
    const profile = learnVoiceProfile(targetPath, args.name || "", args.refText || "");
    const state = await buildFullState();
    return {
      content: [{ type: "text", text: `Learned voice profile: ${profile.name} (${profile.id})` }],
      structuredContent: { profile, state },
    };
  }

  if (name === "delete_voice_profile") {
    const ok = deleteVoiceProfile(args.profileId);
    const state = await buildFullState();
    return {
      content: [{ type: "text", text: ok ? `Deleted voice profile ${args.profileId}` : `Profile not found: ${args.profileId}` }],
      structuredContent: { deleted: ok, state },
    };
  }

  if (name === "clone_voice_speech") {
    const res = await cloneVoiceSpeech(args.profileId || "", args.text, args.provider || "");
    const state = await buildFullState();
    return {
      content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
      structuredContent: { cloned: res, state },
    };
  }

  if (name === "import_animation") {
    let targetPath = (args.filePath || "").trim();
    if (!targetPath) {
      const picked = await runNativeFilePicker("animation");
      if (picked.cancelled || !picked.path) {
        const state = await buildFullState();
        return { content: [{ type: "text", text: "Import cancelled." }], structuredContent: { cancelled: true, state } };
      }
      targetPath = picked.path;
    }
    const imported = importAnimationFile(targetPath, args.name || "");
    const state = await buildFullState();
    return { content: [{ type: "text", text: `Imported animation: ${imported.name} (${imported.id})` }], structuredContent: { imported, state } };
  }

  if (name === "import_voice") {
    let targetPath = (args.filePath || "").trim();
    if (!targetPath) {
      const picked = await runNativeFilePicker("voice");
      if (picked.cancelled || !picked.path) {
        const state = await buildFullState();
        return { content: [{ type: "text", text: "Voice import cancelled." }], structuredContent: { cancelled: true, state } };
      }
      targetPath = picked.path;
    }
    const savedPath = importVoiceFile(targetPath);
    const state = await buildFullState();
    return { content: [{ type: "text", text: `Imported custom voice: ${savedPath}` }], structuredContent: { savedPath, state } };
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
    return { content: [{ type: "text", text: JSON.stringify(res) }], structuredContent: { actionResult: res, state } };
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
        const child = spawn("powershell.exe", psArgs, { detached: true, stdio: "ignore", windowsHide: true });
        child.unref();
        return {
          content: [{ type: "text", text: "Uninstall script launched cleanly." }],
          structuredContent: { uninstalled: true },
        };
      }
      return { content: [{ type: "text", text: "uninstall.ps1 not found." }], structuredContent: { uninstalled: false } };
    }
    const state = await buildFullState();
    return { content: [{ type: "text", text: JSON.stringify(state.daemon) }], structuredContent: state };
  }

  throw new Error(`Unknown tool: ${name}`);
});

const transport = new StdioServerTransport();
await server.connect(transport);
