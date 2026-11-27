---
name: splash-manager
description: Manage, preview, customize, and install the Antigravity cyberpunk mecha startup animation and boot voice launcher. Use when the user asks to preview, customize, enable/disable, change voice/theme, or hook/restore the Antigravity startup animation.
---

# Antigravity Cyber Splash Manager

This skill manages the zero-intrusion cyberpunk mecha startup animation (`antigravity-splash`).

## Available MCP Tools (`antigravity-splash_splash`)

- `open_splash_panel`: Opens the interactive **Splash Control** UI in the side pane or sidebar.
- `get_splash_status`: Returns current config, available themes, voice presets, and Windows shortcut hook status.
- `update_splash_config`: Updates theme (`cyber-mecha-v1`, `orbital-overdrive`), `windowMode` (`floating` / `fullscreen`), `minDurationMs`, `maxDurationMs`, `tagline`, `accentColor`, `secondaryColor`, and `audio` settings (`sfxEnabled`, `voiceEnabled`, `voicePreset`, `customVoicePath`, `mechaFilter`, `volume`).
- `preview_splash`: Launches `agy-splash-launcher.exe --preview` immediately so the user can see and hear the real Windows animation window.
- `manage_shortcut`: Runs `status`, `install` (hooks Antigravity shortcuts with backup), `restore` (restores original shortcuts), or `create-desktop` (creates a separate `Antigravity (Cyber Boot).lnk` without touching existing shortcuts).

## Creating a Custom Theme

Themes live under `<plugin_root>/themes/<theme-id>/` with a `theme.json` and `index.html`.
When a user asks to design a brand-new startup animation theme, create a new directory there with `theme.json` and a self-contained `index.html` reading `window.AGY_SPLASH_INIT`, posting `"ready"` on first frame and `"skip"` on click/Esc, and exposing `window.__agyTriggerExit`.
