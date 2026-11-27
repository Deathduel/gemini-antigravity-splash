---
name: splash-manager
description: Manage, preview, customize, generate AI neural boot voices (Edge TTS), import animations/voices, and install or uninstall the Antigravity cyberpunk mecha startup animation plugin. Use when the user asks to preview, customize, enable/disable, generate custom boot voice lines, enable random rotation/quiet hours, import a video/GIF animation, or uninstall.
---

# Antigravity Cyber Splash Manager (v1.1.0)

Manages the zero-intrusion cyberpunk mecha startup animation plugin (`antigravity-splash`).

## Available MCP Tools (`antigravity-splash_splash`)

- `open_splash_panel`: Opens the interactive **Cyber Splash v1.1** control panel in the side pane or sidebar.
- `get_splash_status`: Returns current config, built-in and imported themes, voices, and tray daemon / auto-start status.
- `update_splash_config`: Updates `theme`, `playIntroOnLaunch`, `keepAmbientLoop`, `randomOnLaunch`, `lowMemoryIdle`, `mediaFit` (`cover`/`contain`), `quietHours` (`{enabled, start, end}`), `ambientOpacity`, `introDurationMs`, `tagline`, `subtitle`, `accentColor`, `secondaryColor`, and `audio` (`sfxEnabled`, `voiceEnabled`, `voiceSource`: `"voice"` | `"video"`, `voicePreset`, `customVoicePath`, `mechaFilter`, `volume`).
- `generate_neural_voice`: Synthesizes custom Chinese/English boot voice text via Edge Neural TTS (`zh-CN-YunxiNeural`, `zh-CN-XiaoxiaoNeural`, `zh-CN-YunjianNeural`, `en-US-GuyNeural`, `en-US-AriaNeural`) with automatic offline Windows SAPI fallback and sets it active.
- `learn_voice_profile`: Imports a 3–15s reference voice sample (via native file picker or `filePath`) with `name` and `refText` transcript into the reusable voice profile library.
- `delete_voice_profile`: Removes a saved voice profile by `profileId`.
- `clone_voice_speech`: Synthesizes custom boot voice text in the voice of a learned profile using `siliconflow` (CosyVoice2-0.5B), `fish-audio`, `local-f5tts` (local NVIDIA GPU), or `local-gptsovits`.
- `import_animation`: Opens a native Windows file picker (or takes `filePath`) to import `.mp4`/`.webm`/`.mov`/`.gif`/`.webp`/`.png`/`.jpg`/`.svg`/`.html` as a switchable boot animation.
- `import_voice`: Opens a native Windows file picker (or takes `filePath`) to import a custom `.wav`/`.mp3`/`.ogg`/`.m4a` boot voice.
- `delete_imported_theme`: Deletes an imported animation theme by `themeId`.
- `preview_splash`: Controls the independent window-tracked overlay daemon (`play-intro`, `start-ambient`, `stop-overlay`, `start-daemon`, `exit-daemon`).
- `manage_shortcut`: Controls Windows login auto-start (`enable-autostart`, `disable-autostart`, `status`) or cleanly uninstalls the plugin (`uninstall`, optional `keepUserData`).
