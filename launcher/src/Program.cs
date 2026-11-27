using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

namespace AgySplashLauncher
{
    static class Native
    {
        public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
        [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
        [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
        [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
        [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
        [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
        [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);
        [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
        [DllImport("user32.dll")] public static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);
        [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
        [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll", EntryPoint = "GetWindowLong")] static extern int GetWindowLong32(IntPtr h, int idx);
        [DllImport("user32.dll", EntryPoint = "GetWindowLongPtr")] static extern IntPtr GetWindowLongPtr64(IntPtr h, int idx);
        [DllImport("user32.dll", EntryPoint = "SetWindowLong")] static extern int SetWindowLong32(IntPtr h, int idx, int val);
        [DllImport("user32.dll", EntryPoint = "SetWindowLongPtr")] static extern IntPtr SetWindowLongPtr64(IntPtr h, int idx, IntPtr val);

        [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out RECT pvAttribute, int cbAttribute);
        [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out int pvAttribute, int cbAttribute);

        public const int GWL_EXSTYLE = -20;
        public const long WS_EX_TRANSPARENT = 0x00000020L;
        public const long WS_EX_TOOLWINDOW = 0x00000080L;
        public const long WS_EX_LAYERED = 0x00080000L;
        public const long WS_EX_NOACTIVATE = 0x08000000L;
        public const long WS_EX_APPWINDOW = 0x00040000L;

        public const uint LWA_ALPHA = 0x00000002;
        public const uint GW_HWNDPREV = 3;
        public const uint GW_OWNER = 4;

        public static readonly IntPtr HWND_TOP = IntPtr.Zero;
        public const uint SWP_NOACTIVATE = 0x0010;
        public const uint SWP_NOOWNERZORDER = 0x0200;
        public const uint SWP_SHOWWINDOW = 0x0040;
        public const uint SWP_HIDEWINDOW = 0x0080;
        public const int SW_SHOWNOACTIVATE = 4;
        public const int SW_HIDE = 0;

        [StructLayout(LayoutKind.Sequential)]
        public struct RECT
        {
            public int Left, Top, Right, Bottom;
            public int Width { get { return Right - Left; } }
            public int Height { get { return Bottom - Top; } }
        }

        public static long GetExStyle(IntPtr h)
        {
            return IntPtr.Size == 8 ? GetWindowLongPtr64(h, GWL_EXSTYLE).ToInt64() : GetWindowLong32(h, GWL_EXSTYLE);
        }

        public static void SetExStyle(IntPtr h, long v)
        {
            if (IntPtr.Size == 8) SetWindowLongPtr64(h, GWL_EXSTYLE, new IntPtr(v));
            else SetWindowLong32(h, GWL_EXSTYLE, (int)v);
        }

        public static bool GetExtendedBounds(IntPtr h, out RECT r)
        {
            if (DwmGetWindowAttribute(h, 9 /* DWMWA_EXTENDED_FRAME_BOUNDS */, out r, Marshal.SizeOf(typeof(RECT))) == 0
                && r.Right > r.Left && r.Bottom > r.Top)
            {
                return true;
            }
            return GetWindowRect(h, out r);
        }

        public static bool IsCloaked(IntPtr h)
        {
            int v;
            return DwmGetWindowAttribute(h, 14 /* DWMWA_CLOAKED */, out v, 4) == 0 && v != 0;
        }
    }

    public class SplashConfig
    {
        public bool enabled = true;
        public string theme = "cyber-mecha-v1";
        public bool playIntroOnLaunch = true;
        public bool keepAmbientLoop = false;
        public double ambientOpacity = 0.22;
        public int introDurationMs = 3600;
        public string tagline = "ANTIGRAVITY // NEURAL CORE";
        public string subtitle = "Antigravity neural core online. Gravity dampeners engaged.";
        public string accentColor = "#00f0ff";
        public string secondaryColor = "#ff2a6d";
        public string customIntroVideo = "";
        public string customLoopVideo = "";
        public AudioConfig audio = new AudioConfig();
    }

    public class AudioConfig
    {
        public bool sfxEnabled = true;
        public bool voiceEnabled = true;
        public string voiceSource = "voice"; // "voice" | "video"
        public string voicePreset = "cyber-zh";
        public string customVoicePath = "";
        public bool mechaFilter = true;
        public double volume = 0.85;
    }

    public class ControlCommand
    {
        public string action = "";
        public string theme = "";
        public long timestamp = 0;
    }

    static class Logger
    {
        private static readonly string LogPath = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            @"AgySplashLauncher\daemon.log");

        public static void Write(string msg)
        {
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(LogPath));
                if (File.Exists(LogPath) && new FileInfo(LogPath).Length > 262144)
                {
                    File.WriteAllText(LogPath, "", Encoding.UTF8);
                }
                File.AppendAllText(LogPath, DateTime.Now.ToString("HH:mm:ss.fff") + " " + msg + Environment.NewLine, Encoding.UTF8);
            }
            catch { }
        }
    }

    public class SkipPillForm : Form
    {
        public event Action SkipClicked;

        public SkipPillForm()
        {
            this.FormBorderStyle = FormBorderStyle.None;
            this.ShowInTaskbar = false;
            this.StartPosition = FormStartPosition.Manual;
            this.Size = new Size(112, 32);
            this.BackColor = Color.FromArgb(10, 16, 26);
            this.Cursor = Cursors.Hand;

            var lbl = new Label
            {
                Text = "⏭ 跳过开屏",
                Dock = DockStyle.Fill,
                ForeColor = Color.FromArgb(0, 240, 255),
                BackColor = Color.Transparent,
                TextAlign = ContentAlignment.MiddleCenter,
                Font = new Font("Microsoft YaHei UI", 9f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            lbl.Click += (s, e) => { if (SkipClicked != null) SkipClicked(); };
            this.Click += (s, e) => { if (SkipClicked != null) SkipClicked(); };
            this.Controls.Add(lbl);
        }

        protected override bool ShowWithoutActivation { get { return true; } }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                cp.ExStyle |= (int)(Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE);
                return cp;
            }
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            using (var pen = new Pen(Color.FromArgb(0, 240, 255), 1.5f))
            {
                e.Graphics.DrawRectangle(pen, 0, 0, this.Width - 1, this.Height - 1);
            }
        }
    }

    public class OverlayForm : Form
    {
        public readonly WebView2 WebView;

        public OverlayForm()
        {
            this.FormBorderStyle = FormBorderStyle.None;
            this.ShowInTaskbar = false;
            this.StartPosition = FormStartPosition.Manual;
            this.BackColor = Color.FromArgb(6, 9, 15);
            this.Bounds = new Rectangle(-32000, -32000, 100, 100);

            WebView = new WebView2
            {
                Dock = DockStyle.Fill,
                DefaultBackgroundColor = Color.FromArgb(6, 9, 15)
            };
            this.Controls.Add(WebView);
        }

        protected override bool ShowWithoutActivation { get { return true; } }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                cp.ExStyle |= (int)(Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE | Native.WS_EX_LAYERED | Native.WS_EX_TRANSPARENT);
                return cp;
            }
        }

        public void EnsureOverlayStyles(byte alphaByte)
        {
            if (!this.IsHandleCreated) return;
            long ex = Native.GetExStyle(this.Handle);
            long want = (ex | Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE | Native.WS_EX_LAYERED | Native.WS_EX_TRANSPARENT) & ~Native.WS_EX_APPWINDOW;
            bool layeredWasMissing = (ex & Native.WS_EX_LAYERED) == 0;
            if (want != ex)
            {
                Native.SetExStyle(this.Handle, want);
            }
            if (layeredWasMissing)
            {
                Native.SetLayeredWindowAttributes(this.Handle, 0, alphaByte, Native.LWA_ALPHA);
            }
        }

        public void SetLayerAlpha(byte alphaByte)
        {
            if (!this.IsHandleCreated) return;
            EnsureOverlayStyles(alphaByte);
            Native.SetLayeredWindowAttributes(this.Handle, 0, alphaByte, Native.LWA_ALPHA);
        }
    }

    public enum OverlayPhase { Idle, Intro, Ambient, FadingOut }

    public class SplashDaemonContext : ApplicationContext
    {
        private readonly string _rootDir;
        private readonly string _dataDir;
        private readonly string _configPath;
        private readonly string _controlPath;
        private readonly string _themesRoot;
        private readonly string _audioDir;
        private readonly string _userDataDir;

        private SplashConfig _config;
        private OverlayForm _overlay;
        private SkipPillForm _skipPill;
        private NotifyIcon _tray;
        private FileSystemWatcher _watcher;

        private System.Windows.Forms.Timer _tickTimer;
        private System.Windows.Forms.Timer _scanTimer;

        private bool _webReady = false;
        private string _loadedTheme = "";
        private OverlayPhase _phase = OverlayPhase.Idle;
        private IntPtr _targetHwnd = IntPtr.Zero;
        private IntPtr _sessionMainHwnd = IntPtr.Zero;
        private bool _hasPlayedForCurrentSession = false;
        private int _closedTicks = 0;
        private bool _overlayVisible = false;
        private bool _mediaDoneSignal = false;
        private bool _waitingForMedia = false;

        private readonly Stopwatch _introClock = new Stopwatch();
        private double _currentAlpha = 0.0;
        private byte _lastAppliedAlpha = 255;
        private bool _ramping = false;
        private double _rampFrom = 0.0;
        private double _rampTo = 0.0;
        private double _rampDurationMs = 0.0;
        private DateTime _rampStart;
        private Action _rampDone;

        private long _lastControlTs = 0;

        // Tray menu items for live checkmarks
        private ToolStripMenuItem _miPlayIntroOnLaunch;
        private ToolStripMenuItem _miKeepAmbient;
        private ToolStripMenuItem _miAutoStart;

        public SplashDaemonContext(string rootDir, string dataDir, bool playNow)
        {
            _rootDir = rootDir;
            _dataDir = dataDir;
            Directory.CreateDirectory(_dataDir);
            _configPath = Path.Combine(_dataDir, "config.json");
            _controlPath = Path.Combine(_dataDir, "control.json");
            _themesRoot = Path.Combine(_rootDir, "themes");
            _audioDir = Path.Combine(_rootDir, "audio");
            _userDataDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                @"AgySplashLauncher\WebView2Daemon");

            _config = LoadConfig();
            Logger.Write("Daemon started. root=" + _rootDir + " data=" + _dataDir + " playNow=" + playNow);

            SetupTray();
            SetupOverlayForms();
            SetupWatcher();
            SetupTimers();

            // Record existing Antigravity window if already open when daemon starts
            _sessionMainHwnd = FindAntigravityMainWindow();
            _hasPlayedForCurrentSession = (_sessionMainHwnd != IntPtr.Zero) || IsAntigravityProcessRunning();

            // Kick off WebView2 initialization immediately
            InitializeWebViewAsync(playNow);
        }

        private void SetupTray()
        {
            _tray = new NotifyIcon
            {
                Icon = CreateCyberTrayIcon(),
                Text = "Antigravity Cyber Splash (贴窗动效守护)",
                Visible = true
            };

            var menu = new ContextMenuStrip();

            var miPlayNow = new ToolStripMenuItem("▶ 立即在 Antigravity 窗口播一次开屏");
            miPlayNow.Click += (s, e) => TriggerPlayNow(null);

            var miStartAmbient = new ToolStripMenuItem("✨ 开启循环动态背景");
            miStartAmbient.Click += (s, e) => TriggerAmbientOnly();

            var miHide = new ToolStripMenuItem("⏹ 关闭当前浮层画面");
            miHide.Click += (s, e) => StopOverlay(true);

            _miPlayIntroOnLaunch = new ToolStripMenuItem("打开 Antigravity 时播放开屏动画")
            {
                CheckOnClick = true,
                Checked = _config.playIntroOnLaunch
            };
            _miPlayIntroOnLaunch.Click += (s, e) =>
            {
                _config.playIntroOnLaunch = _miPlayIntroOnLaunch.Checked;
                SaveConfig(_config);
            };

            _miKeepAmbient = new ToolStripMenuItem("开屏后保留半透明循环背景")
            {
                CheckOnClick = true,
                Checked = _config.keepAmbientLoop
            };
            _miKeepAmbient.Click += (s, e) =>
            {
                _config.keepAmbientLoop = _miKeepAmbient.Checked;
                SaveConfig(_config);
                if (!_config.keepAmbientLoop && _phase == OverlayPhase.Ambient)
                {
                    StopOverlay(true);
                }
            };

            var miOpacity = new ToolStripMenuItem("循环背景不透明度");
            foreach (int pct in new[] { 10, 20, 30, 45, 60 })
            {
                int captured = pct;
                var item = new ToolStripMenuItem(captured + "%");
                item.Click += (s, e) =>
                {
                    _config.ambientOpacity = captured / 100.0;
                    SaveConfig(_config);
                    if (_phase == OverlayPhase.Ambient)
                    {
                        RampAlpha(_config.ambientOpacity, 220, null);
                    }
                };
                miOpacity.DropDownItems.Add(item);
            }

            _miAutoStart = new ToolStripMenuItem("开机自动启动守护进程")
            {
                CheckOnClick = true,
                Checked = IsAutoStartEnabled()
            };
            _miAutoStart.Click += (s, e) => SetAutoStart(_miAutoStart.Checked);

            var miUninstall = new ToolStripMenuItem("🗑 彻底卸载 Cyber Splash...");
            miUninstall.Click += (s, e) => ConfirmAndUninstall();

            var miExit = new ToolStripMenuItem("✕ 退出 Cyber Splash");
            miExit.Click += (s, e) => ShutdownDaemon();

            menu.Items.Add(miPlayNow);
            menu.Items.Add(miStartAmbient);
            menu.Items.Add(miHide);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(_miPlayIntroOnLaunch);
            menu.Items.Add(_miKeepAmbient);
            menu.Items.Add(miOpacity);
            menu.Items.Add(_miAutoStart);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(miUninstall);
            menu.Items.Add(miExit);

            _tray.ContextMenuStrip = menu;
            _tray.DoubleClick += (s, e) => TriggerPlayNow(null);
        }

        private static Icon CreateCyberTrayIcon()
        {
            using (var bmp = new Bitmap(32, 32))
            using (var g = Graphics.FromImage(bmp))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.Clear(Color.Transparent);
                using (var bg = new SolidBrush(Color.FromArgb(10, 15, 25)))
                using (var border = new Pen(Color.FromArgb(0, 240, 255), 2.2f))
                {
                    var poly = new[]
                    {
                        new Point(7, 2), new Point(25, 2), new Point(30, 7), new Point(30, 25),
                        new Point(25, 30), new Point(7, 30), new Point(2, 25), new Point(2, 7)
                    };
                    g.FillPolygon(bg, poly);
                    g.DrawPolygon(border, poly);
                }
                using (var brush = new LinearGradientBrush(new Point(8, 6), new Point(24, 26), Color.FromArgb(0, 240, 255), Color.FromArgb(255, 42, 109)))
                {
                    var chevron = new[] { new Point(16, 6), new Point(25, 24), new Point(20, 24), new Point(16, 15), new Point(12, 24), new Point(7, 24) };
                    g.FillPolygon(brush, chevron);
                }
                return Icon.FromHandle(bmp.GetHicon());
            }
        }

        private void SetupOverlayForms()
        {
            _overlay = new OverlayForm();
            // Show offscreen at alpha=255 so WinForms marks Form & WebView2 Visible=true
            // and Chromium initializes its compositor without occlusion throttling
            _overlay.Bounds = new Rectangle(-32000, -32000, 900, 560);
            _overlay.Show();
            _overlay.SetLayerAlpha(255);

            _skipPill = new SkipPillForm();
            var __ = _skipPill.Handle;
            _skipPill.SkipClicked += () => FinishIntroAndTransition(true);
        }

        private async void InitializeWebViewAsync(bool playNowOnReady)
        {
            try
            {
                Directory.CreateDirectory(_userDataDir);
                // --disable-direct-composition prevents black WebView2 surface under WS_EX_LAYERED on Windows
                var opts = new CoreWebView2EnvironmentOptions(
                    "--autoplay-policy=no-user-gesture-required --disable-direct-composition");
                var env = await CoreWebView2Environment.CreateAsync(null, _userDataDir, opts);
                await _overlay.WebView.EnsureCoreWebView2Async(env);

                var core = _overlay.WebView.CoreWebView2;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.IsZoomControlEnabled = false;

                if (Directory.Exists(_audioDir))
                {
                    core.SetVirtualHostNameToFolderMapping("audio.local", _audioDir, CoreWebView2HostResourceAccessKind.Allow);
                }

                core.NavigationCompleted += (s, e) =>
                {
                    Logger.Write("NavigationCompleted: success=" + e.IsSuccess + " status=" + e.WebErrorStatus);
                };

                core.WebMessageReceived += (s, args) =>
                {
                    string msg = args.TryGetWebMessageAsString();
                    if (msg.StartsWith("log:") || msg.StartsWith("err:"))
                    {
                        Logger.Write("JS " + msg);
                    }
                    else if (msg == "media-playing" && _phase == OverlayPhase.Intro)
                    {
                        _waitingForMedia = true;
                        _mediaDoneSignal = false;
                    }
                    else if (msg == "intro-done" && _phase == OverlayPhase.Intro)
                    {
                        _mediaDoneSignal = true;
                        if (_introClock.ElapsedMilliseconds >= Math.Max(1200, _config.introDurationMs))
                        {
                            FinishIntroAndTransition();
                        }
                    }
                    else if (msg == "skip" && _phase == OverlayPhase.Intro)
                    {
                        FinishIntroAndTransition(true);
                    }
                };

                _webReady = true;
                Logger.Write("WebView2 initialized and warm.");

                if (playNowOnReady)
                {
                    TriggerPlayNow(null);
                }
                else
                {
                    await LoadThemeIntoWebViewAsync(_config.theme, false);
                    _overlay.Hide();
                }
            }
            catch (Exception ex)
            {
                Logger.Write("WebView2 init error: " + ex.ToString());
            }
        }

        private string ResolveThemeDir(string themeId)
        {
            if (string.IsNullOrEmpty(themeId)) themeId = "cyber-mecha-v1";
            string importedDir = Path.Combine(_dataDir, "imported_themes", themeId);
            if (Directory.Exists(importedDir)) return importedDir;
            string builtinDir = Path.Combine(_themesRoot, themeId);
            if (Directory.Exists(builtinDir)) return builtinDir;
            return Path.Combine(_themesRoot, "cyber-mecha-v1");
        }

        private async Task LoadThemeIntoWebViewAsync(string themeId, bool forceReload)
        {
            if (!_webReady) return;
            if (string.IsNullOrEmpty(themeId)) themeId = "cyber-mecha-v1";
            string themeDir = ResolveThemeDir(themeId);

            var core = _overlay.WebView.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping("splash.local", themeDir, CoreWebView2HostResourceAccessKind.Allow);

            string customVoiceUrl = MapSingleFile(core, "customvoice.local", _config.audio != null ? _config.audio.customVoicePath : "");
            string customIntroVideoUrl = MapSingleFile(core, "customintro.local", _config.customIntroVideo);
            string customLoopVideoUrl = MapSingleFile(core, "customloop.local", _config.customLoopVideo);

            var initPayload = new Dictionary<string, object>
            {
                { "config", _config },
                { "audioBaseUrl", "https://audio.local/" },
                { "customVoiceUrl", customVoiceUrl },
                { "customIntroVideoUrl", customIntroVideoUrl },
                { "customLoopVideoUrl", customLoopVideoUrl },
                { "daemonMode", true }
            };

            string json = new JavaScriptSerializer().Serialize(initPayload);

            if (forceReload || !string.Equals(_loadedTheme, themeId, StringComparison.OrdinalIgnoreCase))
            {
                _loadedTheme = themeId;
                var tcs = new TaskCompletionSource<bool>();
                EventHandler<CoreWebView2NavigationCompletedEventArgs> handler = null;
                handler = (s, e) =>
                {
                    core.NavigationCompleted -= handler;
                    tcs.TrySetResult(true);
                };
                core.NavigationCompleted += handler;
                await core.AddScriptToExecuteOnDocumentCreatedAsync("window.AGY_SPLASH_INIT = " + json + ";");
                core.Navigate("https://splash.local/index.html");
                await Task.WhenAny(tcs.Task, Task.Delay(2500));
            }
            else
            {
                try
                {
                    await core.ExecuteScriptAsync("window.AGY_SPLASH_INIT = " + json + "; if (window.__agyUpdateConfig) window.__agyUpdateConfig(window.AGY_SPLASH_INIT);");
                }
                catch { }
            }
        }

        private static string MapSingleFile(CoreWebView2 core, string hostName, string filePath)
        {
            if (string.IsNullOrEmpty(filePath) || !File.Exists(filePath)) return "";
            try
            {
                string dir = Path.GetDirectoryName(filePath);
                string file = Path.GetFileName(filePath);
                core.SetVirtualHostNameToFolderMapping(hostName, dir, CoreWebView2HostResourceAccessKind.Allow);
                return "https://" + hostName + "/" + Uri.EscapeDataString(file);
            }
            catch { return ""; }
        }

        private void SetupWatcher()
        {
            try
            {
                _watcher = new FileSystemWatcher(_dataDir, "*.json")
                {
                    NotifyFilter = NotifyFilters.LastWrite | NotifyFilters.CreationTime | NotifyFilters.FileName,
                    EnableRaisingEvents = true
                };
                FileSystemEventHandler onChange = (s, e) =>
                {
                    try
                    {
                        if (_overlay != null && _overlay.IsHandleCreated)
                        {
                            _overlay.BeginInvoke(new Action(() => HandleDataDirChange(e.Name)));
                        }
                    }
                    catch { }
                };
                _watcher.Changed += onChange;
                _watcher.Created += onChange;
            }
            catch (Exception ex)
            {
                Logger.Write("Watcher error: " + ex.Message);
            }
        }

        private async void HandleDataDirChange(string fileName)
        {
            await Task.Delay(60); // debounce atomic writes
            if (string.Equals(fileName, "config.json", StringComparison.OrdinalIgnoreCase))
            {
                var next = LoadConfig();
                bool themeChanged = !string.Equals(next.theme, _config.theme, StringComparison.OrdinalIgnoreCase);
                _config = next;
                _miPlayIntroOnLaunch.Checked = _config.playIntroOnLaunch;
                _miKeepAmbient.Checked = _config.keepAmbientLoop;

                if (_webReady)
                {
                    await LoadThemeIntoWebViewAsync(_config.theme, themeChanged);
                }

                if (!_config.enabled)
                {
                    StopOverlay(true);
                }
                else if (_phase == OverlayPhase.Ambient)
                {
                    if (!_config.keepAmbientLoop) StopOverlay(true);
                    else RampAlpha(ClampOpacity(_config.ambientOpacity), 160, null);
                }
                Logger.Write("Config reloaded live. theme=" + _config.theme + " ambientOpacity=" + _config.ambientOpacity);
            }
            else if (string.Equals(fileName, "control.json", StringComparison.OrdinalIgnoreCase))
            {
                ProcessControlFile();
            }
        }

        private void ProcessControlFile()
        {
            try
            {
                if (!File.Exists(_controlPath)) return;
                string raw = File.ReadAllText(_controlPath, Encoding.UTF8);
                var cmd = new JavaScriptSerializer().Deserialize<ControlCommand>(raw);
                if (cmd == null || cmd.timestamp <= _lastControlTs) return;
                _lastControlTs = cmd.timestamp;
                Logger.Write("Control command received: " + cmd.action);

                if (cmd.action == "play-intro")
                {
                    TriggerPlayNow(cmd.theme);
                }
                else if (cmd.action == "start-ambient")
                {
                    TriggerAmbientOnly();
                }
                else if (cmd.action == "stop-overlay")
                {
                    StopOverlay(true);
                }
                else if (cmd.action == "exit-daemon")
                {
                    ShutdownDaemon();
                }
            }
            catch { }
        }

        private void SetupTimers()
        {
            // Fast 20ms tracking + alpha animation loop (only does work when overlay is active)
            _tickTimer = new System.Windows.Forms.Timer { Interval = 20 };
            _tickTimer.Tick += (s, e) => OnTick();
            _tickTimer.Start();

            // 450ms Antigravity window presence detector
            _scanTimer = new System.Windows.Forms.Timer { Interval = 450 };
            _scanTimer.Tick += (s, e) => ScanAntigravityLaunch();
            _scanTimer.Start();
        }

        private static bool IsAntigravityProcessRunning()
        {
            var procs = Process.GetProcessesByName("Antigravity");
            bool any = procs.Length > 0;
            foreach (var p in procs) { try { p.Dispose(); } catch { } }
            return any;
        }

        private void ScanAntigravityLaunch()
        {
            if (!_webReady || !_config.enabled) return;

            bool procRunning = IsAntigravityProcessRunning();
            // Even when minimized / hidden on another virtual desktop, Native.IsWindow(_sessionMainHwnd) stays TRUE.
            // It only becomes FALSE when the user actually closes/exits the Antigravity window!
            bool sessionWindowStillAlive = (_sessionMainHwnd != IntPtr.Zero) && Native.IsWindow(_sessionMainHwnd);

            if (!procRunning || (_hasPlayedForCurrentSession && _sessionMainHwnd != IntPtr.Zero && !sessionWindowStillAlive))
            {
                // Double-check no other Antigravity top-level window replaced it immediately
                IntPtr otherWin = procRunning ? FindAntigravityMainWindow() : IntPtr.Zero;
                if (otherWin != IntPtr.Zero)
                {
                    _sessionMainHwnd = otherWin;
                    _closedTicks = 0;
                    return;
                }

                _closedTicks++;
                // Require ~1.4s with Antigravity closed before re-arming for the next launch
                if (_closedTicks >= 3)
                {
                    if (_hasPlayedForCurrentSession)
                    {
                        _hasPlayedForCurrentSession = false;
                        _sessionMainHwnd = IntPtr.Zero;
                        Logger.Write("Antigravity window/process closed; armed for next cold launch.");
                    }
                    if (_phase != OverlayPhase.Idle)
                    {
                        StopOverlay(false);
                    }
                }
                return;
            }

            _closedTicks = 0;

            // Already played for this running Antigravity window: never replay on minimize/restore/alt-tab
            if (_hasPlayedForCurrentSession) return;

            IntPtr found = FindAntigravityMainWindow();
            if (found != IntPtr.Zero)
            {
                _hasPlayedForCurrentSession = true;
                _sessionMainHwnd = found;
                _targetHwnd = found;
                Logger.Write("Detected cold Antigravity launch! hwnd=" + found);
                if (_config.playIntroOnLaunch)
                {
                    StartIntroOnTarget(found, _config.theme);
                }
                else if (_config.keepAmbientLoop)
                {
                    StartAmbientOnTarget(found);
                }
            }
        }

        public async void TriggerPlayNow(string themeOverride)
        {
            if (!_webReady) return;
            IntPtr hwnd = FindAntigravityMainWindow();
            if (hwnd == IntPtr.Zero)
            {
                Logger.Write("TriggerPlayNow: no visible Antigravity window found.");
                return;
            }
            _targetHwnd = hwnd;
            _sessionMainHwnd = hwnd;
            _hasPlayedForCurrentSession = true;
            string theme = string.IsNullOrEmpty(themeOverride) ? _config.theme : themeOverride;
            await StartIntroOnTarget(hwnd, theme);
        }

        public async void TriggerAmbientOnly()
        {
            if (!_webReady) return;
            IntPtr hwnd = FindAntigravityMainWindow();
            if (hwnd == IntPtr.Zero) return;
            _targetHwnd = hwnd;
            _sessionMainHwnd = hwnd;
            _hasPlayedForCurrentSession = true;
            await StartAmbientOnTarget(hwnd);
        }

        private async Task StartIntroOnTarget(IntPtr hwnd, string themeId)
        {
            _targetHwnd = hwnd;
            _phase = OverlayPhase.Intro;
            _ramping = false;
            _waitingForMedia = false;
            _mediaDoneSignal = false;
            _introClock.Restart();

            // Position & show overlay first so WebView2 renders and completes navigation at full speed
            PositionAndShowOverlay(hwnd, true, 255);
            _currentAlpha = 1.0;

            bool needReload = !string.Equals(_loadedTheme, themeId, StringComparison.OrdinalIgnoreCase);
            await LoadThemeIntoWebViewAsync(themeId, needReload);

            // Restart intro clock right as the visual animation begins
            _introClock.Restart();

            try
            {
                await _overlay.WebView.CoreWebView2.ExecuteScriptAsync("if (window.__agySetPhase) window.__agySetPhase('intro');");
            }
            catch { }
            Logger.Write("Started Intro phase on hwnd=" + hwnd + " theme=" + themeId);
        }

        private async Task StartAmbientOnTarget(IntPtr hwnd)
        {
            _targetHwnd = hwnd;
            await LoadThemeIntoWebViewAsync(_config.theme, false);

            _phase = OverlayPhase.Ambient;
            double targetAlpha = ClampOpacity(_config.ambientOpacity);
            PositionAndShowOverlay(hwnd, false, 0);
            _currentAlpha = 0.0;

            try
            {
                await _overlay.WebView.CoreWebView2.ExecuteScriptAsync("if (window.__agySetPhase) window.__agySetPhase('ambient');");
            }
            catch { }

            RampAlpha(targetAlpha, 420, null);
            Logger.Write("Started Ambient Loop on hwnd=" + hwnd + " alpha=" + targetAlpha);
        }

        private void FinishIntroAndTransition(bool skipped = false)
        {
            if (_phase != OverlayPhase.Intro) return;
            _skipPill.Hide();

            if (skipped && _webReady)
            {
                // Immediately silence boot voice, SFX, and video on user skip
                try
                {
                    _overlay.WebView.CoreWebView2.ExecuteScriptAsync(
                        "if (window.__agyStopAudio) window.__agyStopAudio(); else if (window.__agySetPhase) window.__agySetPhase('idle');");
                }
                catch { }
            }

            if (_config.keepAmbientLoop)
            {
                _phase = OverlayPhase.Ambient;
                try
                {
                    _overlay.WebView.CoreWebView2.ExecuteScriptAsync("if (window.__agySetPhase) window.__agySetPhase('ambient');");
                }
                catch { }
                double target = ClampOpacity(_config.ambientOpacity);
                RampAlpha(target, skipped ? 220 : 650, null);
                Logger.Write("Intro -> Ambient transition, targetAlpha=" + target + " skipped=" + skipped);
            }
            else if (skipped)
            {
                // User clicked Skip: stop audio immediately and dismiss overlay right away
                _phase = OverlayPhase.FadingOut;
                RampAlpha(0.0, 150, () => StopOverlay(false));
                Logger.Write("Intro skipped -> audio stopped & immediate close.");
            }
            else
            {
                _phase = OverlayPhase.FadingOut;
                try
                {
                    _overlay.WebView.CoreWebView2.ExecuteScriptAsync("if (window.__agyTriggerExit) window.__agyTriggerExit();");
                }
                catch { }
                RampAlpha(0.0, 3000, () => StopOverlay(false));
                Logger.Write("Intro -> 3s smooth fade out started.");
            }
        }

        private void StopOverlay(bool fadeOut)
        {
            if (fadeOut && _overlayVisible && _currentAlpha > 0.02)
            {
                _skipPill.Hide();
                RampAlpha(0.0, 260, () => StopOverlay(false));
                return;
            }

            _phase = OverlayPhase.Idle;
            _ramping = false;
            _overlayVisible = false;
            _currentAlpha = 0.0;
            _skipPill.Hide();
            _overlay.Hide();
            if (_webReady)
            {
                try
                {
                    _overlay.WebView.CoreWebView2.ExecuteScriptAsync("if (window.__agySetPhase) window.__agySetPhase('idle');");
                }
                catch { }
            }
        }

        private void PositionAndShowOverlay(IntPtr targetHwnd, bool showSkip, byte initialAlpha)
        {
            Native.RECT r;
            if (!Native.GetExtendedBounds(targetHwnd, out r)) return;

            if (!_overlay.Visible) _overlay.Show();
            _overlay.Bounds = new Rectangle(r.Left, r.Top, r.Width, r.Height);
            _overlay.WebView.Bounds = new Rectangle(0, 0, r.Width, r.Height);
            _overlay.WebView.Visible = true;
            _overlay.PerformLayout();

            IntPtr anchor = FindZOrderAnchor(targetHwnd);
            _overlay.SetLayerAlpha(initialAlpha);
            _lastAppliedAlpha = initialAlpha;

            Native.SetWindowPos(
                _overlay.Handle, anchor,
                r.Left, r.Top, r.Width, r.Height,
                Native.SWP_NOACTIVATE | Native.SWP_NOOWNERZORDER | Native.SWP_SHOWWINDOW);
            _overlay.EnsureOverlayStyles(initialAlpha);
            _overlayVisible = true;

            if (showSkip)
            {
                int sx = r.Right - _skipPill.Width - 22;
                int sy = r.Top + 48;
                if (!_skipPill.Visible) _skipPill.Show();
                _skipPill.Bounds = new Rectangle(sx, sy, _skipPill.Width, _skipPill.Height);
                Native.SetWindowPos(
                    _skipPill.Handle, anchor,
                    sx, sy, _skipPill.Width, _skipPill.Height,
                    Native.SWP_NOACTIVATE | Native.SWP_NOOWNERZORDER | Native.SWP_SHOWWINDOW);
            }
            else
            {
                _skipPill.Hide();
            }
        }

        private IntPtr FindZOrderAnchor(IntPtr targetHwnd)
        {
            IntPtr cur = Native.GetWindow(targetHwnd, Native.GW_HWNDPREV);
            int guard = 0;
            while (cur != IntPtr.Zero && guard++ < 16)
            {
                if (cur != _overlay.Handle && cur != _skipPill.Handle)
                {
                    return cur;
                }
                cur = Native.GetWindow(cur, Native.GW_HWNDPREV);
            }
            return Native.HWND_TOP;
        }

        private void OnTick()
        {
            if (_phase == OverlayPhase.Idle) return;

            if (_targetHwnd == IntPtr.Zero || !Native.IsWindow(_targetHwnd))
            {
                StopOverlay(false);
                return;
            }

            bool targetVisible = Native.IsWindowVisible(_targetHwnd)
                && !Native.IsIconic(_targetHwnd)
                && !Native.IsCloaked(_targetHwnd);

            if (!targetVisible)
            {
                if (_overlayVisible)
                {
                    _overlayVisible = false;
                    _overlay.Hide();
                    _skipPill.Hide();
                }
                return;
            }

            // Follow window bounds & exact Z-order
            Native.RECT r;
            if (Native.GetExtendedBounds(_targetHwnd, out r) && r.Width >= 200 && r.Height >= 150)
            {
                if (!_overlay.Visible) _overlay.Show();
                if (_overlay.Width != r.Width || _overlay.Height != r.Height)
                {
                    _overlay.Bounds = new Rectangle(r.Left, r.Top, r.Width, r.Height);
                    _overlay.WebView.Bounds = new Rectangle(0, 0, r.Width, r.Height);
                    _overlay.PerformLayout();
                }
                IntPtr anchor = FindZOrderAnchor(_targetHwnd);
                uint flags = Native.SWP_NOACTIVATE | Native.SWP_NOOWNERZORDER | (_overlayVisible ? 0u : Native.SWP_SHOWWINDOW);
                Native.SetWindowPos(_overlay.Handle, anchor, r.Left, r.Top, r.Width, r.Height, flags);
                _overlayVisible = true;

                if (_phase == OverlayPhase.Intro)
                {
                    if (!_skipPill.Visible) _skipPill.Show();
                    int sx = r.Right - _skipPill.Width - 22;
                    int sy = r.Top + 48;
                    Native.SetWindowPos(
                        _skipPill.Handle, anchor,
                        sx, sy, _skipPill.Width, _skipPill.Height,
                        Native.SWP_NOACTIVATE | Native.SWP_NOOWNERZORDER | Native.SWP_SHOWWINDOW);
                }
            }

            // Intro timer check: never cut off active voice/video mid-playback!
            if (_phase == OverlayPhase.Intro)
            {
                int minDur = Math.Max(1400, _config.introDurationMs);
                int hardMaxDur = _waitingForMedia ? 60000 : Math.Max(minDur + 8000, 15000);
                long elapsed = _introClock.ElapsedMilliseconds;
                bool mediaFinished = !_waitingForMedia || _mediaDoneSignal;
                if ((elapsed >= minDur && mediaFinished) || elapsed >= hardMaxDur)
                {
                    FinishIntroAndTransition();
                }
            }

            // Smooth alpha ramp
            if (_ramping)
            {
                double t = _rampDurationMs <= 1 ? 1.0 : (DateTime.Now - _rampStart).TotalMilliseconds / _rampDurationMs;
                if (t >= 1.0)
                {
                    _ramping = false;
                    _currentAlpha = _rampTo;
                    ApplyCurrentAlpha();
                    var cb = _rampDone;
                    _rampDone = null;
                    if (cb != null) cb();
                }
                else
                {
                    // Smooth S-curve (ease-in-out) for cinematic 3s fade-out
                    double ease = t * t * (3.0 - 2.0 * t);
                    _currentAlpha = _rampFrom + (_rampTo - _rampFrom) * ease;
                    ApplyCurrentAlpha();
                }
            }
            else
            {
                _overlay.EnsureOverlayStyles(_lastAppliedAlpha);
            }
        }

        private void RampAlpha(double to, double durationMs, Action onDone)
        {
            _rampFrom = _currentAlpha;
            _rampTo = Math.Max(0.0, Math.Min(1.0, to));
            _rampDurationMs = Math.Max(0.0, durationMs);
            _rampStart = DateTime.Now;
            _rampDone = onDone;
            _ramping = true;
        }

        private void ApplyCurrentAlpha()
        {
            byte b = (byte)Math.Round(Math.Max(0.0, Math.Min(1.0, _currentAlpha)) * 255.0);
            if (b != _lastAppliedAlpha)
            {
                _lastAppliedAlpha = b;
                _overlay.SetLayerAlpha(b);
            }
        }

        private static double ClampOpacity(double v)
        {
            return Math.Max(0.0, Math.Min(0.65, v));
        }

        public static IntPtr FindAntigravityMainWindow()
        {
            var procs = Process.GetProcessesByName("Antigravity");
            if (procs.Length == 0) return IntPtr.Zero;
            var pids = new HashSet<uint>(procs.Select(p => (uint)p.Id));
            IntPtr best = IntPtr.Zero;
            long bestArea = 0;

            Native.EnumWindows((hWnd, lParam) =>
            {
                uint pid;
                Native.GetWindowThreadProcessId(hWnd, out pid);
                if (!pids.Contains(pid)) return true;
                if (Native.GetWindow(hWnd, Native.GW_OWNER) != IntPtr.Zero) return true;
                if (!Native.IsWindowVisible(hWnd) || Native.IsIconic(hWnd) || Native.IsCloaked(hWnd)) return true;
                if (Native.GetWindowTextLength(hWnd) == 0) return true;

                Native.RECT r;
                if (Native.GetExtendedBounds(hWnd, out r) && r.Width >= 400 && r.Height >= 300)
                {
                    long area = (long)r.Width * r.Height;
                    if (area > bestArea)
                    {
                        bestArea = area;
                        best = hWnd;
                    }
                }
                return true;
            }, IntPtr.Zero);

            return best;
        }

        private SplashConfig LoadConfig()
        {
            var cfg = new SplashConfig();
            string[] sources = new[] { Path.Combine(_rootDir, "config.default.json"), _configPath };
            var ser = new JavaScriptSerializer();
            foreach (var p in sources)
            {
                try
                {
                    if (File.Exists(p))
                    {
                        var loaded = ser.Deserialize<SplashConfig>(File.ReadAllText(p, Encoding.UTF8));
                        if (loaded != null)
                        {
                            if (loaded.audio == null) loaded.audio = new AudioConfig();
                            cfg = loaded;
                        }
                    }
                }
                catch { }
            }
            return cfg;
        }

        private void SaveConfig(SplashConfig cfg)
        {
            try
            {
                Directory.CreateDirectory(_dataDir);
                File.WriteAllText(_configPath, new JavaScriptSerializer().Serialize(cfg), Encoding.UTF8);
            }
            catch { }
        }

        private static bool IsAutoStartEnabled()
        {
            try
            {
                using (var key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", false))
                {
                    return key != null && key.GetValue("AntigravityCyberSplash") != null;
                }
            }
            catch { return false; }
        }

        private void SetAutoStart(bool enable)
        {
            try
            {
                using (var key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", true))
                {
                    if (key == null) return;
                    if (enable)
                    {
                        string exe = Process.GetCurrentProcess().MainModule.FileName;
                        key.SetValue("AntigravityCyberSplash", "\"" + exe + "\" --daemon");
                    }
                    else
                    {
                        key.DeleteValue("AntigravityCyberSplash", false);
                    }
                }
            }
            catch { }
        }

        private void ConfirmAndUninstall()
        {
            var r = MessageBox.Show(
                "确认彻底卸载 Antigravity Cyber Splash 吗？\n\n将停止守护进程、清除开机自启项、清理缓存并删除插件目录（不会影响 Antigravity 本体）。",
                "卸载 Antigravity Cyber Splash",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Warning);
            if (r != DialogResult.Yes) return;

            try
            {
                string scriptPath = Path.Combine(_rootDir, "scripts", "uninstall.ps1");
                string tempScript = Path.Combine(Path.GetTempPath(), "agy-splash-uninstall.ps1");
                if (File.Exists(scriptPath))
                {
                    File.Copy(scriptPath, tempScript, true);
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = "powershell.exe",
                        Arguments = "-NoProfile -ExecutionPolicy Bypass -File \"" + tempScript + "\" -Force",
                        WindowStyle = ProcessWindowStyle.Hidden,
                        CreateNoWindow = true,
                        UseShellExecute = false
                    });
                }
            }
            catch { }
            ShutdownDaemon();
        }

        private void ShutdownDaemon()
        {
            try
            {
                _tickTimer.Stop();
                _scanTimer.Stop();
                if (_watcher != null) _watcher.Dispose();
                _tray.Visible = false;
                _tray.Dispose();
                _skipPill.Close();
                _overlay.Close();
            }
            catch { }
            ExitThread();
        }
    }

    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            Native.SetProcessDPIAware();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool playNow = false;
            bool stopCmd = false;
            string themeOverride = "";
            string dataDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
                @".gemini\antigravity\plugin_data\antigravity-splash");

            for (int i = 0; i < args.Length; i++)
            {
                string a = args[i];
                if (a == "--play-now" || a == "--preview") playNow = true;
                else if (a == "--stop") stopCmd = true;
                else if (a == "--theme" && i + 1 < args.Length) themeOverride = args[++i];
                else if (a == "--data-dir" && i + 1 < args.Length) dataDir = args[++i];
            }

            Directory.CreateDirectory(dataDir);
            string controlPath = Path.Combine(dataDir, "control.json");

            bool createdNew;
            using (var mutex = new Mutex(true, @"Local\AgyCyberSplashDaemon_v2", out createdNew))
            {
                if (!createdNew)
                {
                    // Daemon already running: forward instant command via control.json and exit immediately!
                    string action = stopCmd ? "exit-daemon" : (playNow ? "play-intro" : "");
                    if (!string.IsNullOrEmpty(action))
                    {
                        var cmd = new ControlCommand
                        {
                            action = action,
                            theme = themeOverride,
                            timestamp = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
                        };
                        File.WriteAllText(controlPath, new JavaScriptSerializer().Serialize(cmd), Encoding.UTF8);
                    }
                    return;
                }

                if (stopCmd) return;

                string rootDir = ResolveRootDir(AppDomain.CurrentDomain.BaseDirectory);
                Application.Run(new SplashDaemonContext(rootDir, dataDir, playNow));
            }
        }

        private static string ResolveRootDir(string exeDir)
        {
            string cur = exeDir.TrimEnd('\\', '/');
            for (int i = 0; i < 4; i++)
            {
                if (Directory.Exists(Path.Combine(cur, "themes"))) return cur;
                var parent = Directory.GetParent(cur);
                if (parent == null) break;
                cur = parent.FullName;
            }
            return exeDir;
        }
    }
}
