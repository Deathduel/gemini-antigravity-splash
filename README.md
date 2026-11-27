# Antigravity Cyber Splash

> 零侵入式 **赛博朋克机械质感** Antigravity 开机动画 + 机甲语音 + 任意自定义动画导入插件（Windows 10 / 11）

不修改 `Antigravity.exe` 本体或 `app.asar`，也不篡改系统快捷方式——通过轻量级 Windows 系统托盘贴窗守护进程（`39 KB`）自动监听 Antigravity 冷启动，在主窗口上精准覆盖播放开机动画，同时提供 Antigravity 官方 **MCP App 可视化控制面板** 与 **Skill**。

---

## 核心特性

- **零侵入 & 升级免疫**：不修改 Antigravity 应用本体与快捷方式，官方自动更新完全不受影响。
- **仅冷启动触发一次**：采用进程级生命周期追踪，运行中最小化、切换软件或切回 Antigravity 绝不重复播放；只有彻底退出后再次启动才自动播放。
- **重装赛博机甲视听引擎（`cyber-mecha-v1`）**：
  - 双开液压装甲快门 + **6 层精密工业机械转盘**（36 齿外齿轮 + 72 格游标刻度盘 + 45° 顿挫步进棘轮 + 4 向液压夹爪 + 8 叶高速涡轮 + 立体反重力核心）；
  - 全动态实时遥测诊断面板（`0.0% → 100.0% SYNC`），与真实语音/视频时长精准同步至 `100%`；
  - Web Audio 实时机械伺服/液压音效合成 + 4 套中/英开机语音 + 机甲无线电声效滤波（Mecha Radio Filter）+ 实时语音声波频谱柱；
  - 语音播报完成后 **3 秒电影级 S 曲线平滑淡出**，播完彻底隐藏不留浮层（淡出期间支持鼠标键盘点击穿透）。
- **一键任意替换开机动画 & 语音**：
  - 控制面板支持唤起 Windows 原生文件选择器，一键导入任意本地 **`.mp4` / `.webm` / `.mov` / `.gif` / `.webp` / `.png` / `.jpg` / `.svg` / `.html`** 作为开机动画，并自动附加同步进度条；
  - 支持导入任意本地 **`.wav` / `.mp3` / `.ogg` / `.m4a`** 替换开机语音。
- **双控体验**：
  - **Antigravity 内置面板**：安装后在左侧边栏或辅助面板打开 **Cyber Splash**，实时换肤、调参、导入动画、点击播放、开关开机自启；
  - **Windows 右下角托盘 `⚡`**：右键随时手动播放、调节设置或退出守护进程。

---

## 快速安装

### 方式一：下载 Release 便携包（推荐，免编译）

1. 前往 [Releases](https://github.com/Deathduel/antigravity-splash/releases) 下载 `antigravity-splash-v1.0.0-win-x64.zip` 并解压；
2. 在解压目录右键打开 PowerShell 运行：
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1
   ```
3. 打开 Antigravity，在左侧边栏点击 **Cyber Splash** 即可体验并一键开启「开机自启守护」。

### 方式二：从源码一键构建并安装

需要 Windows 10/11（系统自带 `.NET Framework 4.x` 与 `Edge WebView2 Runtime`）及 `Node.js 18+`：

```powershell
git clone https://github.com/Deathduel/antigravity-splash.git
cd antigravity-splash
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
```

如需同时注册 Windows 开机自启托盘守护进程：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1 -EnableAutoStart
```

---

## 目录结构

```text
antigravity-splash/
├── launcher/src/Program.cs          # Windows 原生贴窗守护进程 + 系统托盘 (C# + WebView2)
├── themes/
│   ├── cyber-mecha-v1/              # 默认：重装赛博机甲 6 层齿轮转盘 + HUD 自检
│   └── orbital-overdrive/           # 极速赛博霓虹星环主题
├── server/
│   ├── mcp-server.mjs               # Antigravity MCP Server（配置、控制、文件导入）
│   ├── ui/                          # MCP App 控制面板源码 (esbuild 单文件打包)
│   └── build-ui.mjs
├── plugin/                          # Antigravity 官方插件清单、MCP 配置与 splash-manager Skill
├── scripts/
│   ├── setup.ps1                    # 一键拉依赖 + 编译 + 安装插件
│   ├── build-launcher.ps1           # 编译 agy-splash-launcher.exe
│   ├── generate-voices.ps1          # 生成默认中/英开机语音 WAV
│   ├── install-plugin.ps1           # 同步安装至 ~/.gemini/config/plugins/antigravity-splash
│   ├── package-release.ps1          # 打包 Release zip
│   └── pick-file.ps1                # 原生 Windows 文件选择器
└── config.default.json              # 默认配置
```

---

## 致谢与灵感

Windows 贴窗浮层与 Z-Order 跟随思路参考了 [wynneceles/ai-boot-animations](https://github.com/wynneceles/ai-boot-animations)。

## License

[MIT](LICENSE)
