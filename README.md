# Gemini Antigravity Cyber Splash

[![Release](https://img.shields.io/github/v/release/Deathduel/gemini-antigravity-splash?style=flat-square&color=00f0ff)](https://github.com/Deathduel/gemini-antigravity-splash/releases)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%2F%2011-0078d4?style=flat-square)](https://github.com/Deathduel/gemini-antigravity-splash)
[![License](https://img.shields.io/github/license/Deathduel/gemini-antigravity-splash?style=flat-square&color=ff2a6d)](LICENSE)

> 零侵入式 **赛博朋克机械质感** Antigravity 开机动画 + **Edge AI 神经语音生成** + **零样本声音克隆工坊** + 任意自定义动画导入插件（Windows 10 / 11）

不修改 `Antigravity.exe` 本体或 `app.asar`，也不篡改系统快捷方式——通过轻量级 Windows 系统托盘贴窗守护进程（`~51 KB`）自动监听 Antigravity 冷启动，在主窗口上精准覆盖播放开机动画，同时提供 Antigravity 官方 **MCP App 可视化控制面板** 与 **Skill**，支持一键零残留卸载。

![Cyber Mecha Core 启动画面预览](docs/preview-mecha.png)

---

## 一行命令快速安装（Windows 10 / 11）

打开 **PowerShell** 粘贴回车，自动下载最新 Release、安装插件、注册开机自启并启动系统托盘守护进程（无需任何编译环境）：

```powershell
[Net.ServicePointManager]::SecurityProtocol='Tls12'; irm https://raw.githubusercontent.com/Deathduel/gemini-antigravity-splash/main/scripts/web-install.ps1 | iex
```

*(如无法直连 GitHub Raw，可使用 jsDelivr 镜像：)*
```powershell
[Net.ServicePointManager]::SecurityProtocol='Tls12'; irm https://cdn.jsdelivr.net/gh/Deathduel/gemini-antigravity-splash@main/scripts/web-install.ps1 | iex
```

---

## 核心特性（v1.2.0）

- **零侵入 & 升级免疫**：不修改 Antigravity 应用本体与快捷方式，官方自动更新完全不受影响；通过 Windows 任务计划服务（`Schedule.Service`）独立脱离主进程 Job Object，退出 Antigravity 时托盘守护依然稳定常驻，重启即播。
- **🧬 音色学习与零样本声音克隆工坊（v1.2 新增）**：
  - 上传一段 **3~15 秒参考语音** + 参考原文即可建立可复用的专属「音色档案」，之后输入任意开机台词即可用该音色合成新语音并自动应用；
  - 原生集成 **4 种声音克隆后端**（硅基流动 CosyVoice2 / Fish Audio / 本地 NVIDIA GPU F5-TTS / 本地 GPT-SoVITS），云端直连与本地离线全覆盖；
  - API Key 仅保存在本机 `%USERPROFILE%\.gemini\antigravity\plugin_data\antigravity-splash\config.json`，不会泄露到仓库。
- **仅冷启动触发一次 + 休眠防误触**：
  - 进程与主窗口句柄（`HWND`）双追踪：运行中最小化、Alt+Tab 切换应用或切虚拟桌面绝不重复播放；
  - 监听系统休眠唤醒与锁屏解锁事件，唤醒后自动静默保护 4 秒防误触发；
  - **Per-Monitor DPI V2 跨屏适配**：多显示器不同缩放比例下仍 100% 严丝合缝贴窗。
- **重装赛博机甲视听引擎（`cyber-mecha-v1`）**：
  - 双开液压装甲快门 + **6 层精密工业机械转盘**（36 齿外齿轮 + 72 格游标刻度盘 + 45° 顿挫步进棘轮 + 4 向液压夹爪 + 8 叶高速涡轮 + 立体反重力核心）；
  - 全动态实时遥测诊断面板（`0.0% → 100.0% SYNC`），与真实语音/视频时长精准同步至 `100%`；
  - 自然播完后 **3 秒电影级 S 曲线平滑淡出**（点击穿透不留浮层）；播放期间随时可按 **`Esc` 快捷键** 或点击右上角 **「⏭ 跳过 [ESC]」** 瞬间切断音频并关闭。
- **Edge AI 神经语音生成 + 机甲声效滤波**：
  - 内置 **Edge Neural TTS**（云希 / 晓晓 / 云健 / Guy / Aria 等多声线，离线自动回退 Windows 本地语音），输入任意中/英文台词即可一键生成 AI 开机语音；
  - 支持叠加实时 **机甲无线电声效滤波**、实时语音声波频谱柱与 **🌙 深夜勿扰静音时段**（支持跨午夜，自动只播画面不出声）。
- **任意替换开机动画 & 随机轮播**：
  - 支持原生文件选择器（UTF-8 Base64 传输，完美兼容中文路径）导入任意 **`.mp4` / `.webm` / `.mov` / `.gif` / `.webp` / `.png` / `.jpg` / `.svg` / `.html`**；
  - 支持 **🎲 每次冷启动随机轮播**、**`cover` 铺满 / `contain` 完整居中** 画面适配、以及导入视频音频来源切换（默认使用内置/AI 语音，或切为视频原声）；
  - 可选 **💤 空闲释放 WebView2 省内存模式**（空闲 45 秒自动释放渲染进程内存，关闭 Antigravity 后自动预热）。

---

## Antigravity 内置控制面板（MCP App）

在 Antigravity 侧边栏打开 **Cyber Splash** 面板，即可可视化管理主题、导入动画、生成 AI 神经语音以及进行音色学习与声音克隆：

![Cyber Splash 控制面板预览](docs/preview-panel.png)

---

## 🧬 音色学习与声音克隆工坊指南

### 两步克隆专属开机语音

1. **Step 1：学习音色建档**
   - 在面板 **「05 // 🧬 音色学习与声音克隆工坊」** 中填写音色名称（如「凯瑟琳」「机甲副官」）与参考音频里说过的原台词；
   - 点击 **「🎙 选择参考语音并学习建档」**，选择一段 **3~15 秒、背景干净、单人说话** 的 `.wav / .mp3 / .m4a / .ogg / .flac` 音频。
2. **Step 2：选择引擎并合成新台词**
   - 点击选中已学习的音色卡片 → 选择声音克隆引擎 → 输入想让它播报的新开机台词 → 点击 **「🧬 克隆生成并设为开机语音」**；
   - 合成完成后会自动应用为当前开机语音，点击面板顶部 **「▶ 立即预览」** 即可现场试听。

### 4 种声音克隆引擎对比

| 引擎 | 运行方式 | 硬件要求 | 特点与适用场景 | 配置方式 |
| :--- | :--- | :--- | :--- | :--- |
| **硅基流动 `CosyVoice2-0.5B`** (`siliconflow`) | 云端 API | 无（国内直连） | 上手最快，自动上传参考音频并缓存云端 `voiceUri`，二次合成秒出声 | 在面板填写 SiliconFlow API Key |
| **Fish Audio** (`fish-audio`) | 云端 API | 无 | 零样本音色还原极强，尤其适合二次元/游戏角色配音 | 在面板填写 Fish Audio API Key |
| **本地 F5-TTS** (`local-f5tts`) | 本地离线 | NVIDIA GPU (≥4GB 显存) + Python 3.10~3.12 | **完全免费无限次、数据不出本机**，支持独立虚拟环境一键部署 | 运行下方本地部署脚本 |
| **本地 GPT-SoVITS** (`local-gptsovits`) | 本地 HTTP API | 已部署 GPT-SoVITS | 直接复用已有 GPT-SoVITS 服务（默认 `http://127.0.0.1:9880/tts`） | 在面板填写本地 API 地址 |

### 一键部署本地 NVIDIA GPU 离线克隆（F5-TTS）

如果你有 NVIDIA 独立显卡（如 RTX 3060 / 4060 及以上），可运行以下脚本在隔离目录 `%LOCALAPPDATA%\AgySplashLauncher\cloner-venv` 中自动安装 PyTorch CUDA + `f5-tts`（不污染全局 Python 环境）：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-local-cloner.ps1
```

---

## 💬 自然语言指令 & MCP 工具一览

安装插件后，也可以直接在 Antigravity 对话中用自然语言操控：

- *“预览一下现在的赛博开机动画”*
- *“用云希声线生成一句开机语音：指挥官，反重力核心已上线”*
- *“学习这段参考音频的音色，然后帮我克隆一句新的开机台词”*
- *“开启 23:00 到 08:00 的深夜静音时段，并打开随机轮播”*

插件内置的 MCP Server (`antigravity-splash_splash`) 提供以下工具：

| 工具名 | 功能说明 |
| :--- | :--- |
| `open_splash_panel` | 在侧边栏打开 Cyber Splash 可视化控制面板 |
| `get_splash_status` | 查看守护进程状态、开机自启、主题列表、已学音色库与本地 GPU 引擎状态 |
| `update_splash_config` | 更新主题、标语、字幕、配色、音效滤波、随机轮播、深夜勿扰与克隆配置 |
| `generate_neural_voice` | 使用 Edge Neural TTS 生成任意中/英文 AI 神经开机语音（离线回退 SAPI） |
| `learn_voice_profile` | 导入 3~15 秒参考语音并保存为可复用的专属音色档案 |
| `clone_voice_speech` | 使用指定音色档案与克隆引擎将任意文本合成为开机语音并立即应用 |
| `delete_voice_profile` | 删除指定音色档案及其本地参考音频 |
| `import_animation` | 导入本地视频/动图/图片/HTML 作为开机动画 |
| `import_voice` | 导入本地音频文件作为自定义开机语音 |
| `delete_imported_theme` | 删除已导入的自定义主题 |
| `preview_splash` | 立即在当前 Antigravity 窗口上触发一次完整预览 |
| `manage_shortcut` | 开启/关闭 Windows 开机自启、重启或退出托盘守护进程 |

---

## 其他安装方式

### 方式二：下载 Release 便携包

1. 前往 [Releases](https://github.com/Deathduel/gemini-antigravity-splash/releases) 下载 `gemini-antigravity-splash-v1.2.0-win-x64.zip` 并解压；
2. 运行：
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1
   ```

### 方式三：从源码一键构建并安装

需要 Windows 10/11（自带 `.NET Framework 4.x` 与 `Edge WebView2 Runtime`）及 `Node.js 18+`：

```powershell
git clone https://github.com/Deathduel/gemini-antigravity-splash.git
cd gemini-antigravity-splash
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1 -EnableAutoStart
```

---

## 一键彻底卸载（零残留）

提供 3 种卸载入口，自动停止守护进程、清除开机自启注册表与计划任务、清理 WebView2 缓存与日志并删除插件目录（不影响 Antigravity 本体）：

1. **Antigravity 面板**：在 **Cyber Splash** 面板点击 **「🗑 彻底卸载插件」**（5 秒内二次点击确认）；
2. **Windows 系统托盘**：右键右下角 `⚡` 图标 → **「🗑 彻底卸载 Cyber Splash…」**；
3. **脚本命令行**：
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\uninstall.ps1
   ```
   *(追加 `-KeepUserData` 可保留已导入的动画、音色档案、语音与配置)*

---

## 目录结构

```text
gemini-antigravity-splash/
├── .github/workflows/release.yml    # GitHub Actions 自动编译与 Release 发版工作流
├── docs/                            # README 高清实拍预览图
├── launcher/src/Program.cs          # Windows 贴窗守护进程 + 系统托盘 (C# + WebView2 + DPI V2 + Esc 热键)
├── themes/
│   ├── cyber-mecha-v1/              # 默认：重装赛博机甲 6 层齿轮转盘 + 动态遥测 HUD
│   └── orbital-overdrive/           # 极速赛博霓虹星环主题
├── server/
│   ├── mcp-server.mjs               # Antigravity MCP Server（配置、Edge TTS、零样本声音克隆、导入、卸载）
│   ├── ui/                          # MCP App 控制面板源码 (esbuild 单文件打包)
│   └── build-ui.mjs
├── plugin/                          # Antigravity 官方插件清单、MCP 配置与 splash-manager Skill
├── scripts/
│   ├── web-install.ps1              # 一行 PowerShell 在线安装器
│   ├── setup.ps1                    # 源码一键拉依赖 + 编译 + 安装
│   ├── setup-local-cloner.ps1       # 一键部署本地 NVIDIA GPU F5-TTS 隔离虚拟环境
│   ├── uninstall.ps1                # 一键零残留卸载脚本
│   ├── build-launcher.ps1           # 编译 agy-splash-launcher.exe
│   ├── generate-voices.ps1          # 生成默认中/英开机语音 WAV
│   ├── install-plugin.ps1           # 同步安装至 ~/.gemini/config/plugins/antigravity-splash
│   ├── package-release.ps1          # 打包零依赖 Release zip (esbuild 内联依赖)
│   ├── publish-github.ps1           # 一键推送 GitHub 并创建 Release
│   ├── capture-previews.ps1         # Edge Headless 生成高清预览截图
│   └── pick-file.ps1                # 原生 Windows UTF-8 Base64 文件选择器
└── config.default.json              # 默认配置
```

---

## 常见问题（FAQ）

- **重启 Antigravity 后没有播放动画？**
  检查右下角系统托盘是否有 `⚡` 图标；若没有，可在面板点击「🚀 重启守护并预览」或开启「开机自启」。本插件已通过 Windows 任务计划服务脱离 Antigravity 主进程树，正常退出 Antigravity 不会关闭守护进程。
- **点击跳过后声音还会继续播吗？**
  不会。点击 **「⏭ 跳过 [ESC]」** 或按下键盘 **`Esc`** 会立即关闭 Web Audio `AudioContext`、静音并暂停 `<video>` / `<audio>`，并在 150ms 内瞬切关闭浮层。
- **自定义 / AI 语音导入后不响？**
  请检查面板中 **「04 // 语音来源」** 是否选为 *“使用原版内置 / AI 生成开机语音”*，且未处于 **深夜勿扰静音时段**。所有自定义音频均通过内联 Base64 注入 WebView2，不受跨域策略拦截。

---

## 更新日志

- **v1.2.0**：
  - 新增「🧬 音色学习与声音克隆工坊」，支持 3~15 秒参考语音建档及 4 种克隆后端（SiliconFlow CosyVoice2 / Fish Audio / 本地 NVIDIA GPU F5-TTS / 本地 GPT-SoVITS）；
  - 新增隔离环境一键安装脚本 `setup-local-cloner.ps1`；
  - 优化本地语音导入：选中 `imported_voices` 中已有语音或重复导入同内容音频时自动按路径与 SHA-256 去重复用，不再产生多余副本；配置文件读取兼容 UTF-8 BOM；
  - 修复重新导入动画后仍播放旧动画：导入的视频/图片改用带内容哈希的唯一文件名（`media-<hash>-<ts>.mp4`），避免 WebView2 按同一 URL 命中旧缓存。
- **v1.1.0**：新增 Edge AI 神经语音生成、随机轮播、深夜勿扰静音时段、空闲释放 WebView2 省内存模式、全局 `Esc` 秒跳过静音、任务计划脱离 Job Object 保活、休眠唤醒 4 秒防误触与 Per-Monitor DPI V2 跨屏适配。
- **v1.0.0**：首发零侵入贴窗守护进程、`cyber-mecha-v1` / `orbital-overdrive` 主题、自定义动画与语音导入、MCP App 面板与一键零残留卸载。

---

## 致谢与灵感

Windows 贴窗浮层与 Z-Order 跟随思路参考了 [wynneceles/ai-boot-animations](https://github.com/wynneceles/ai-boot-animations)。

## License

[MIT](LICENSE)
