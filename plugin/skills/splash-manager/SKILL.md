---
name: splash-manager
description: Manage, preview, customize, import animations/voices, and install or uninstall the Antigravity cyberpunk mecha startup animation and boot voice launcher. Use when the user asks to preview, customize, enable/disable, change voice/theme, import a video/GIF animation, or uninstall the Antigravity startup animation.
---

# Antigravity Cyber Splash Manager

Manages the zero-intrusion cyberpunk mecha startup animation plugin (`antigravity-splash`).

## Available MCP Tools (`antigravity-splash_splash`)

- `open_splash_panel`: Opens the interactive **Cyber Splash** control panel in the side pane or sidebar.
- `get_splash_status`: Returns current config, built-in and imported themes, voices, and tray daemon / auto-start status.
- `update_splash_config`: Updates theme, `playIntroOnLaunch`, `keepAmbientLoop`, `ambientOpacity`, `introDurationMs`, `tagline`, `subtitle`, `accentColor`, `secondaryColor`, and `audio` (`sfxEnabled`, `voiceEnabled`, `voiceSource`: `"voice"` | `"video"`, `voicePreset`, `customVoicePath`, `mechaFilter`, `volume`).
- `import_animation`: Opens a native Windows file picker (or takes `filePath`) to import `.mp4`/`.webm`/`.mov`/`.gif`/`.webp`/`.png`/`.jpg`/`.svg`/`.html` as a switchable boot animation.
- `import_voice`: Opens a native Windows file picker (or takes `filePath`) to import a custom `.wav`/`.mp3`/`.ogg`/`.m4a` boot voice.
- `delete_imported_theme`: Deletes an imported animation theme by `themeId`.
- `preview_splash`: Controls the window-tracked overlay daemon (`play-intro`, `start-ambient`, `stop-overlay`, `start-daemon`, `exit-daemon`).
- `manage_shortcut`: Controls Windows login auto-start (`enable-autostart`, `disable-autostart`, `status`) or cleanly uninstalls the plugin (`uninstall`, optional `keepUserData`).
