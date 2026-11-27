import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Antigravity Cyber Splash", version: "1.2.0" }, {});
let currentState = null;
let livePushTimer = null;
const $ = (id) => document.getElementById(id);

function showToast(msg, isError = false) {
  const el = $("toast");
  el.textContent = msg;
  el.className = "toast show" + (isError ? " error" : "");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => { el.className = "toast"; }, 3400);
}

function renderState(state) {
  if (!state || !state.config) return;
  currentState = state;
  const cfg = state.config;
  const audio = cfg.audio || {};
  const quiet = cfg.quietHours || {};
  const daemon = state.daemon || {};

  const badge = $("daemonBadge");
  if (daemon.running) {
    badge.textContent = daemon.autoStart ? "托盘守护运行中 · 已自启" : "托盘守护运行中 ⚡";
    badge.className = "badge active";
  } else {
    badge.textContent = "守护未启动（点击播放自动拉起）";
    badge.className = "badge";
  }
  $("autoStartBtn").textContent = daemon.autoStart ? "🚫 关闭开机自启" : "🚀 开启开机自启守护";

  const themeGrid = $("themeGrid");
  themeGrid.innerHTML = "";
  for (const t of state.themes || []) {
    const card = document.createElement("div");
    card.className = "theme-card" + (cfg.theme === t.id ? " active" : "");
    card.innerHTML = `
      <div class="theme-top">
        <div class="theme-title">${t.name}</div>
        <span class="theme-tag">${t.imported ? "已导入" : "内置"}</span>
      </div>
      <div class="theme-id">${t.id}</div>
      <div class="theme-desc">${t.description || ""}</div>
    `;
    card.onclick = () => {
      cfg.theme = t.id;
      renderState(state);
      scheduleLiveSave();
      showToast(`已切换开机动画：${t.name}`);
    };
    if (t.imported) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "del-btn";
      delBtn.textContent = "删除此导入动画";
      delBtn.onclick = async (ev) => {
        ev.stopPropagation();
        try {
          const res = await app.callServerTool({ name: "delete_imported_theme", arguments: { themeId: t.id } });
          if (res?.structuredContent?.state) renderState(res.structuredContent.state);
          showToast(`已删除：${t.name}`);
        } catch (e) {
          showToast("删除失败: " + e.message, true);
        }
      };
      card.appendChild(delBtn);
    }
    themeGrid.appendChild(card);
  }

  $("enabledToggle").checked = cfg.enabled !== false;
  $("playIntroToggle").checked = cfg.playIntroOnLaunch !== false;
  $("randomToggle").checked = cfg.randomOnLaunch === true;
  $("lowMemToggle").checked = cfg.lowMemoryIdle === true;
  $("keepAmbientToggle").checked = cfg.keepAmbientLoop === true;
  $("ambientOpacityWrap").classList.toggle("show", cfg.keepAmbientLoop === true);
  $("mediaFit").value = cfg.mediaFit || "cover";

  $("quietToggle").checked = quiet.enabled === true;
  $("quietRangeWrap").classList.toggle("show", quiet.enabled === true);
  $("quietStart").value = quiet.start || "23:00";
  $("quietEnd").value = quiet.end || "08:00";

  const ambPct = Math.round((cfg.ambientOpacity ?? 0.22) * 100);
  $("ambientOpacity").value = ambPct;
  $("ambientOpacityVal").textContent = `${ambPct}%`;

  const dur = Number(cfg.introDurationMs || 3600);
  $("introDuration").value = dur;
  $("introDurationVal").textContent = `${dur} ms`;

  $("tagline").value = cfg.tagline || "";
  $("subtitle").value = cfg.subtitle || "";
  $("accentColor").value = cfg.accentColor || "#00f0ff";
  $("secondaryColor").value = cfg.secondaryColor || "#ff2a6d";

  $("sfxToggle").checked = audio.sfxEnabled !== false;
  $("voiceToggle").checked = audio.voiceEnabled !== false;
  $("mechaFilterToggle").checked = audio.mechaFilter !== false;
  $("voiceSource").value = audio.voiceSource || "voice";
  const volPct = Math.round((audio.volume ?? 0.85) * 100);
  $("volumeRange").value = volPct;
  $("volumeVal").textContent = `${volPct}%`;
  $("customVoicePath").value = audio.customVoicePath || "";

  const voiceSelect = $("voicePreset");
  voiceSelect.innerHTML = "";
  for (const v of state.voices || []) {
    const opt = document.createElement("option");
    opt.value = v.id;
    opt.textContent = v.label;
    if (v.id === audio.voicePreset) opt.selected = true;
    voiceSelect.appendChild(opt);
  }

  // Voice Cloning Studio state
  const vc = cfg.voiceClone || {};
  $("cloneProvider").value = vc.provider || "siliconflow";
  $("cloneApiKey").value = vc.apiKey || "";
  $("cloneLocalApiUrl").value = vc.localApiUrl || "http://127.0.0.1:9880/tts";
  syncCloneProviderFields();

  const clonerBadge = $("localClonerBadge");
  if (state.localClonerReady) {
    clonerBadge.textContent = "本地 F5-TTS GPU 已就绪";
    clonerBadge.className = "badge active";
  } else {
    clonerBadge.textContent = "云端可用 · 本地 F5-TTS 未安装";
    clonerBadge.className = "badge";
  }

  const vpGrid = $("voiceProfileGrid");
  vpGrid.innerHTML = "";
  const profiles = state.voiceProfiles || [];
  if (profiles.length === 0) {
    const empty = document.createElement("div");
    empty.className = "hint";
    empty.textContent = "暂无已学习音色。请在上方 STEP 1 填写名称/原文并选择一段 3~15 秒的参考音频。";
    vpGrid.appendChild(empty);
  } else {
    for (const p of profiles) {
      const card = document.createElement("div");
      card.className = "theme-card" + (vc.activeProfileId === p.id ? " active" : "");
      card.innerHTML = `
        <div class="theme-top">
          <div class="theme-title">🎙 ${p.name}</div>
          <span class="theme-tag">${p.siliconflowUri ? "已同步云端" : "已建档"}</span>
        </div>
        <div class="theme-id">${p.originalFile || p.id}</div>
        <div class="theme-desc">${p.refText ? "原文：" + p.refText : "（未填写参考原文）"}</div>
      `;
      card.onclick = () => {
        cfg.voiceClone = { ...(cfg.voiceClone || {}), activeProfileId: p.id };
        renderState(state);
        scheduleLiveSave();
        showToast(`已选中音色：${p.name}`);
      };
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "del-btn";
      delBtn.textContent = "删除此音色";
      delBtn.onclick = async (ev) => {
        ev.stopPropagation();
        try {
          const res = await app.callServerTool({ name: "delete_voice_profile", arguments: { profileId: p.id } });
          if (res?.structuredContent?.state) renderState(res.structuredContent.state);
          showToast(`已删除音色：${p.name}`);
        } catch (e) {
          showToast("删除失败: " + e.message, true);
        }
      };
      card.appendChild(delBtn);
      vpGrid.appendChild(card);
    }
  }
}

function syncCloneProviderFields() {
  const p = $("cloneProvider").value;
  $("cloneApiKeyWrap").style.display = (p === "siliconflow" || p === "fish-audio") ? "flex" : "none";
  $("cloneLocalUrlWrap").style.display = (p === "local-gptsovits") ? "flex" : "none";
}

function collectConfig() {
  return {
    enabled: $("enabledToggle").checked,
    theme: currentState?.config?.theme || "cyber-mecha-v1",
    playIntroOnLaunch: $("playIntroToggle").checked,
    randomOnLaunch: $("randomToggle").checked,
    lowMemoryIdle: $("lowMemToggle").checked,
    keepAmbientLoop: $("keepAmbientToggle").checked,
    mediaFit: $("mediaFit").value,
    ambientOpacity: Number($("ambientOpacity").value) / 100,
    introDurationMs: Number($("introDuration").value),
    tagline: $("tagline").value.trim() || "ANTIGRAVITY // NEURAL CORE",
    subtitle: $("subtitle").value.trim(),
    accentColor: $("accentColor").value,
    secondaryColor: $("secondaryColor").value,
    quietHours: {
      enabled: $("quietToggle").checked,
      start: $("quietStart").value || "23:00",
      end: $("quietEnd").value || "08:00",
    },
    audio: {
      sfxEnabled: $("sfxToggle").checked,
      voiceEnabled: $("voiceToggle").checked,
      voiceSource: $("voiceSource").value,
      voicePreset: $("voicePreset").value,
      customVoicePath: $("customVoicePath").value.trim(),
      mechaFilter: $("mechaFilterToggle").checked,
      volume: Number($("volumeRange").value) / 100,
    },
    voiceClone: {
      provider: $("cloneProvider").value,
      apiKey: $("cloneApiKey").value.trim(),
      activeProfileId: currentState?.config?.voiceClone?.activeProfileId || "",
      localApiUrl: $("cloneLocalApiUrl").value.trim() || "http://127.0.0.1:9880/tts",
    },
  };
}

async function saveConfig(silent = false) {
  const res = await app.callServerTool({ name: "update_splash_config", arguments: collectConfig() });
  if (res?.structuredContent) renderState(res.structuredContent);
  if (!silent) showToast("已保存并实时生效");
}

function scheduleLiveSave() {
  clearTimeout(livePushTimer);
  livePushTimer = setTimeout(() => { saveConfig(true).catch(() => {}); }, 100);
}

$("ambientOpacity").addEventListener("input", (e) => { $("ambientOpacityVal").textContent = `${e.target.value}%`; scheduleLiveSave(); });
$("introDuration").addEventListener("input", (e) => { $("introDurationVal").textContent = `${e.target.value} ms`; scheduleLiveSave(); });
$("volumeRange").addEventListener("input", (e) => { $("volumeVal").textContent = `${e.target.value}%`; scheduleLiveSave(); });
$("keepAmbientToggle").addEventListener("change", (e) => { $("ambientOpacityWrap").classList.toggle("show", e.target.checked); scheduleLiveSave(); });
$("quietToggle").addEventListener("change", (e) => { $("quietRangeWrap").classList.toggle("show", e.target.checked); scheduleLiveSave(); });

for (const id of [
  "enabledToggle", "playIntroToggle", "randomToggle", "lowMemToggle", "mediaFit",
  "quietStart", "quietEnd", "sfxToggle", "voiceToggle", "mechaFilterToggle",
  "voiceSource", "voicePreset", "accentColor", "secondaryColor",
  "cloneProvider", "cloneApiKey", "cloneLocalApiUrl"
]) {
  $(id).addEventListener("change", () => {
    if (id === "cloneProvider") syncCloneProviderFields();
    scheduleLiveSave();
  });
}

$("learnVoiceBtn").addEventListener("click", async () => {
  try {
    showToast("请在弹出的文件框中选择 3~15 秒的参考语音...");
    const res = await app.callServerTool({
      name: "learn_voice_profile",
      arguments: {
        name: $("learnProfileName").value.trim(),
        refText: $("learnProfileRefText").value.trim(),
      },
    });
    const sc = res?.structuredContent;
    if (sc?.state) renderState(sc.state);
    if (sc?.cancelled) showToast("已取消音色导入");
    else if (sc?.profile) {
      $("learnProfileName").value = "";
      $("learnProfileRefText").value = "";
      showToast(`已学习并建档音色：${sc.profile.name}`);
    }
  } catch (e) {
    showToast("音色学习失败: " + e.message, true);
  }
});

$("cloneGenBtn").addEventListener("click", async () => {
  const text = $("cloneTargetText").value.trim();
  if (!text) {
    showToast("请先输入要克隆生成的新开机台词", true);
    return;
  }
  const btn = $("cloneGenBtn");
  btn.disabled = true;
  btn.textContent = "⏳ 正在克隆生成语音...";
  try {
    await saveConfig(true);
    const res = await app.callServerTool({
      name: "clone_voice_speech",
      arguments: {
        text,
        profileId: currentState?.config?.voiceClone?.activeProfileId || "",
        provider: $("cloneProvider").value,
      },
    });
    const sc = res?.structuredContent;
    if (sc?.state) renderState(sc.state);
    if (sc?.cloned) {
      showToast(`已用「${sc.cloned.profileName}」克隆生成并设为开机语音（${sc.cloned.engine}）`);
    }
  } catch (e) {
    showToast("克隆失败: " + e.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = "🧬 克隆生成并设为开机语音";
  }
});

$("saveBtn").addEventListener("click", () => saveConfig(false).catch((e) => showToast("保存失败: " + e.message, true)));

$("genNeuralBtn").addEventListener("click", async () => {
  const text = $("neuralTextInput").value.trim();
  if (!text) {
    showToast("请先输入要合成的开机台词", true);
    return;
  }
  const btn = $("genNeuralBtn");
  btn.disabled = true;
  btn.textContent = "⏳ 正在合成神经语音...";
  try {
    const res = await app.callServerTool({
      name: "generate_neural_voice",
      arguments: {
        text,
        voice: $("neuralVoiceSelect").value,
        rate: $("neuralRateSelect").value,
      },
    });
    const sc = res?.structuredContent;
    if (sc?.state) renderState(sc.state);
    const engineLabel = sc?.generated?.engine === "edge-neural" ? "Edge AI 神经语音" : "本地系统语音(离线回退)";
    showToast(`已生成并设为开机语音（引擎：${engineLabel}）`);
  } catch (e) {
    showToast("合成失败: " + e.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = "✨ 一键生成并应用";
  }
});

async function handleImportAnimation() {
  try {
    showToast("请在弹出的系统文件框中选择动画文件...");
    const res = await app.callServerTool({ name: "import_animation", arguments: {} });
    const sc = res?.structuredContent;
    if (sc?.state) renderState(sc.state);
    if (sc?.cancelled) showToast("已取消导入");
    else if (sc?.imported) showToast(`已导入并切换为：${sc.imported.name}`);
  } catch (e) {
    showToast("导入失败: " + e.message, true);
  }
}

$("importAnimBtn").addEventListener("click", handleImportAnimation);
$("importAnimBtn2").addEventListener("click", handleImportAnimation);

$("importVoiceBtn").addEventListener("click", async () => {
  try {
    showToast("请在弹出的文件框中选择语音文件...");
    const res = await app.callServerTool({ name: "import_voice", arguments: {} });
    const sc = res?.structuredContent;
    if (sc?.state) renderState(sc.state);
    if (sc?.cancelled) showToast("已取消选择语音");
    else if (sc?.savedPath) showToast("已导入自定义开机语音");
  } catch (e) {
    showToast("语音导入失败: " + e.message, true);
  }
});

$("clearVoiceBtn").addEventListener("click", async () => {
  $("customVoicePath").value = "";
  await saveConfig(true);
  showToast("已恢复使用内置开机语音预设");
});

$("playNowBtn").addEventListener("click", async () => {
  try {
    await saveConfig(true);
    const res = await app.callServerTool({
      name: "preview_splash",
      arguments: { action: "play-intro", theme: currentState?.config?.theme || "cyber-mecha-v1" },
    });
    if (res?.structuredContent?.state) renderState(res.structuredContent.state);
    showToast("正在播放开机动画（按 Esc 或点右上角可秒跳）...");
  } catch (e) {
    showToast("播放失败: " + e.message, true);
  }
});

$("stopOverlayBtn").addEventListener("click", async () => {
  try {
    const res = await app.callServerTool({ name: "preview_splash", arguments: { action: "stop-overlay" } });
    if (res?.structuredContent?.state) renderState(res.structuredContent.state);
    showToast("已关闭当前画面");
  } catch (e) {
    showToast("操作失败: " + e.message, true);
  }
});

$("autoStartBtn").addEventListener("click", async () => {
  try {
    const currentlyOn = !!currentState?.daemon?.autoStart;
    const res = await app.callServerTool({
      name: "manage_shortcut",
      arguments: { action: currentlyOn ? "disable-autostart" : "enable-autostart" },
    });
    if (res?.structuredContent) renderState(res.structuredContent);
    showToast(currentlyOn ? "已关闭开机自启" : "已开启开机自启守护进程");
  } catch (e) {
    showToast("操作失败: " + e.message, true);
  }
});

$("exitDaemonBtn").addEventListener("click", async () => {
  try {
    const res = await app.callServerTool({ name: "preview_splash", arguments: { action: "exit-daemon" } });
    if (res?.structuredContent?.state) renderState(res.structuredContent.state);
    showToast("已停止后台托盘守护进程");
  } catch (e) {
    showToast("停止失败: " + e.message, true);
  }
});

let uninstallArmed = false;
let uninstallResetTimer = null;
$("uninstallBtn").addEventListener("click", async () => {
  if (!uninstallArmed) {
    uninstallArmed = true;
    $("uninstallBtn").textContent = "⚠️ 再次点击确认彻底卸载";
    showToast("将在 5 秒内等待二次确认（清理守护、自启、缓存与插件目录）", true);
    clearTimeout(uninstallResetTimer);
    uninstallResetTimer = setTimeout(() => {
      uninstallArmed = false;
      $("uninstallBtn").textContent = "🗑 彻底卸载插件";
    }, 5000);
    return;
  }
  uninstallArmed = false;
  clearTimeout(uninstallResetTimer);
  try {
    await app.callServerTool({ name: "manage_shortcut", arguments: { action: "uninstall", keepUserData: false } });
    $("daemonBadge").textContent = "已卸载";
    $("daemonBadge").className = "badge";
    $("uninstallBtn").textContent = "已触发卸载";
    $("uninstallBtn").disabled = true;
    showToast("已启动零残留卸载：关闭守护进程并清理插件与自启项");
  } catch (e) {
    showToast("卸载失败: " + e.message, true);
  }
});

app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    const sc = result.structuredContent;
    renderState(sc.state ? sc.state : sc);
  }
};
app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

await app.connect();
const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

if (!currentState) {
  try {
    const res = await app.callServerTool({ name: "get_splash_status", arguments: {} });
    if (res?.structuredContent) renderState(res.structuredContent);
    else if (res?.content?.[0]?.text) renderState(JSON.parse(res.content[0].text));
  } catch (e) {
    $("daemonBadge").textContent = "连接失败";
    showToast("初始化失败: " + (e?.message || e), true);
  }
}
