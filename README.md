# Gemini Antigravity Cyber Splash

> 零侵入式 **赛博朋克机械质感** Antigravity 开机动画 + Edge AI 神经语音生成 + 任意自定义动画导入插件（Windows 10 / 11）

不修改 `Antigravity.exe` 本体或 `app.asar`，也不篡改系统快捷方式——通过轻量级 Windows 系统托盘贴窗守护进程（`~44 KB`）自动监听 Antigravity 冷启动，在主窗口上精准覆盖播放开机动画，同时提供 Antigravity 官方 **MCP App 可视化控制面板** 与 **Skill**，支持一键零残留卸载。

![Cyber Mecha Core 启动画面预览](docs/preview-mecha.png)

---

## 一行命令快速安装（Windows 10 / 11）

打开 **PowerShell** 粘贴回车，自动下载最新 Release、安装插件、注册开机自启并启动系统托盘守护进程（无需安装任何编译环境）：

```powershell
[Net.ServicePointManager]::SecurityProtocol='Tls12'; irm https://raw.githubusercontent.com/Deathduel/gemini-antigravity-splash/main/scripts/web-install.ps1 | iex
```

*(如无法直连 GitHub Raw，可使用 jsDelivr 镜像：)*
```powershell
[Net.ServicePointManager]::SecurityProtocol='Tls12'; irm https://cdn.jsdelivr.net/gh/Deathduel/gemini-antigravity-splash@main/scripts/web-install.ps1 | iex
```

---

## 核心特性（v1.2.0）

- **零侵入 & 升级免疫**：不修改 Antigravity 应用本体与快捷方式，官方自动更新完全不受影响；通过 Windows 任务计划服务独立脱离主进程 Job Object，退出 Antigravity 时托盘守护稳稳常驻不掉线。
- **🧬 音色学习与零样本声音克隆工坊（v1.2 新增）**：
  - 上传一段 **3~15 秒参考语音** + 参考原文即可建立可复用的专属「音色档案」，随后输入任意开机台词即可用该音色合成新语音并自动应用；
  - 原生支持 **4 种声音克隆后端**自由切换：
    1. **硅基流动 CosyVoice2-0.5B**（国内直连云端，自动缓存云端音色 URI）
    2. **Fish Audio**（云端零样本克隆，二次元/角色音色极强）
    3. **本地 NVIDIA GPU F5-TTS**（完全离线免费无限，提供隔离虚拟环境一键安装脚本 `scripts/setup-local-cloner.ps1`）
    4. **本地 GPT-SoVITS HTTP API**（直连 `http://127.0.0.1:9880/tts`）
- **仅冷启动触发一次 + 休眠防误触**：
  - 进程与主窗口句柄双追踪：运行中最小化、切换应用或切虚拟桌面绝不重复播放；
  - 监听系统休眠唤醒与锁屏解锁事件，唤醒后自动静默保护 4 秒防误触发；
  - **Per-Monitor DPI V2 跨屏适配**：多显示器不同缩放比例下仍 100% 严丝合缝贴窗。
- **重装赛博机甲视听引擎（`cyber-mecha-v1`）**：
  - 双开液压装甲快门 + **6 层精密工业机械转盘**（36 齿外齿轮 + 72 格游标刻度盘 + 45° 顿挫步进棘轮 + 4 向液压夹爪 + 8 叶高速涡轮 + 立体反重力核心）；
  - 全动态实时遥测诊断面板（`0.0% → 100.0% SYNC`），与真实语音/视频时长精准同步至 `100%`；
  - 自然播完后 **3 秒电影级 S 曲线平滑淡出**（点击穿透不留浮层）；播放时随时可按 **`Esc` 快捷键** 或点击右上角 **「⏭ 跳过 [ESC]」** 瞬间静音并关闭。
- **Edge AI 神经语音生成 + 机甲声效滤波**：
  - 内置 **Edge Neural TTS**（云希 / 晓晓 / 云健 / Guy / Aria 等多声线，离线自动回退 Windows 本地语音），在面板输入任意中/英文台词即可一键生成 AI 开机语音；
  - 支持叠加实时 **机甲无线电声效滤波**、实时语音声波频谱柱与 **🌙 深夜勿扰静音时段**（自动只播画面不出声）。
- **任意替换开机动画 & 随机轮播**：
  - 支持原生文件选择器（完美兼容中文路径）导入任意 **`.mp4` / `.webm` / `.mov` / `.gif` / `.webp` / `.png` / `.jpg` / `.svg` / `.html`**；
  - 支持 **🎲 每次冷启动随机轮播**、**`cover` 铺满 / `contain` 完整居中** 画面适配、以及导入视频音频来源切换（默认使用内置/AI 语音，或切为视频原声）；
  - 可选 **💤 空闲释放 WebView2 省内存模式**（空闲 45 秒自动释放渲染进程内存，关闭 Antigravity 后自动预热）。

### Antigravity 内置控制面板（MCP App）

![Cyber Splash 控制面板预览](docs/preview-panel.png)

---

## 其他安装方式

### 方式二：下载 Release 便携包

1. 前往 [Releases](https://github.com/Deathduel/gemini-antigravity-splash/releases) 下载 `gemini-antigravity-splash-v1.1.0-win-x64.zip` 并解压；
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
   *(追加 `-KeepUserData` 可保留已导入的动画、语音与配置)*

---

## 目录结构

```text
gemini-antigravity-splash/
├── .github/workflows/release.yml    # GitHub Actions 自动编译与 Release 发版工作流
├── docs/                            # README 实拍预览图
├── launcher/src/Program.cs          # Windows 贴窗守护进程 + 系统托盘 (C# + WebView2 + DPI V2 + Esc 热键)
├── themes/
│   ├── cyber-mecha-v1/              # 默认：重装赛博机甲 6 层齿轮转盘 + 动态遥测 HUD
│   └── orbital-overdrive/           # 极速赛博霓虹星环主题
├── server/
│   ├── mcp-server.mjs               # Antigravity MCP Server（配置、Edge Neural TTS、文件导入、卸载）
│   ├── ui/                          # MCP App 控制面板源码 (esbuild 单文件打包)
│   └── build-ui.mjs
├── plugin/                          # Antigravity 官方插件清单、MCP 配置与 splash-manager Skill
├── scripts/
│   ├── web-install.ps1              # 一行 PowerShell 在线安装器
│   ├── setup.ps1                    # 源码一键拉依赖 + 编译 + 安装
│   ├── uninstall.ps1                # 一键零残留卸载脚本
│   ├── build-launcher.ps1           # 编译 agy-splash-launcher.exe
│   ├── generate-voices.ps1          # 生成默认中/英开机语音 WAV
│   ├── install-plugin.ps1           # 同步安装至 ~/.gemini/config/plugins/antigravity-splash
│   ├── package-release.ps1          # 打包零依赖 Release zip
│   ├── capture-previews.ps1         # Edge Headless 生成高清预览截图
│   └── pick-file.ps1                # 原生 Windows UTF-8 Base64 文件选择器
└── config.default.json              # 默认配置
```

---

## 致谢与灵感

Windows 贴窗浮层与 Z-Order 跟随思路参考了 [wynneceles/ai-boot-animations](https://github.com/wynneceles/ai-boot-animations)。

## License

[MIT](LICENSE)
