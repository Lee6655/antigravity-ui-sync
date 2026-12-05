---
name: antigravity-ui-sync
description: >-
  Portable one-click installer, update checker, and upgrader for Antigravity's
  Chinese localization, themes, and custom embedded multi-pool sidebar quota card
  (Anarcadia/chuanban-antigravity-theme-patch + ghang/ghang-antigravity-local-ui)
  across Linux, macOS, and Windows without killing the live Antigravity session
  or losing local customizations. Use when the user asks to install, migrate, check,
  update, sync, or repair Antigravity localization, themes, or sidebar quota display
  ("一键安装汉化美化", "检查汉化美化更新", "更新船板主题", "同步配额插件").
---

# Antigravity UI Sync & Portable One-Click Installer

Self-contained skill for installing, checking, and upgrading:
1. **`chuanban-antigravity-theme-patch`** — Themes, fonts, Chinese i18n, live metrics pill, native theme/token-analytics plugins (`core/` + `plugins/` + `user/`).
2. **`ghang-antigravity-local-ui`** — `user/custom.{js,css}` extension (`remote-metrics` + `quota-bar-pro`), bundled with our local patch ([resources/ghang-embedded-card.patch](./resources/ghang-embedded-card.patch)) that embeds a scaled-down multi-pool quota detail card (`Gemini`, `Claude / GPT`, `Argon`, etc.) in the bottom-left sidebar.

## Portable CLI Helper (`scripts/sync.mjs`)

Zero-dependency cross-platform Node.js (`>= 22.0.0`, `>= 22.13.0` recommended) script:

- **Auto-discovered workspace dir (`--dir <path>` or `ANTIGRAVITY_UI_DIR`)**:
  Checks `<skill>/../../..`, current working directory, `~/Documents/Antigravity Config`, and falls back to `~/.gemini/antigravity/ui-repos`.
- **Installed runtime paths**: `~/.gemini/antigravity/theme-patch` (`core/`, `user/`, `install.mjs`), native plugins `~/.gemini/config/plugins/`.

### Mode 1: Fresh Install / Migrate to a New Machine

```bash
node ./scripts/sync.mjs install
# Optional: also auto-download Anthropic & Sarasa fonts
node ./scripts/sync.mjs install --install-fonts
```

What `install` does automatically:
1. Clones `chuanban-antigravity-theme-patch` and `ghang-antigravity-local-ui` if missing.
2. Runs `chuanban/install.mjs install --no-auto-relaunch` (safe while running inside Antigravity).
3. Applies [resources/ghang-embedded-card.patch](./resources/ghang-embedded-card.patch) to `ghang-antigravity-local-ui` via `git apply --3way`.
4. Runs `node --test install.test.mjs quota-bar.test.mjs remote-metrics.test.mjs`.
5. Deploys `ghang` with `--all` (`node install.mjs install --all --json` so `quota-bar-pro` takes over from `chuanban >= v6.3.2`'s built-in manual card via `window.__ag_teardown_quota_bar_fn()`).
6. Runs `chuanban` `install.mjs verify`.

### Mode 2: Check for Upstream Updates

```bash
node ./scripts/sync.mjs check
```

Inspects local commits, `chuanban` `core/manifest.json` version, local customization state, and remote `HEAD`s via `git ls-remote`. Report the comparison to the user and ask before upgrading unless they already asked to update.

### Mode 3: Upgrade Existing Installation (Preserving Local Customization)

```bash
node ./scripts/sync.mjs upgrade
```

Pulls latest `chuanban` (`--no-auto-relaunch`), backs up and stashes `ghang` local edits, pulls `ghang` `origin/main`, pops stash (or applies bundled patch if clean), refreshes `resources/ghang-embedded-card.patch`, runs all unit tests, deploys `--all`, and runs `verify`.

## Conflict Resolution Contract

If `scripts/sync.mjs install` or `upgrade` exits with code **`3`** due to upstream merge conflicts in `ghang-antigravity-local-ui`:
1. Read [references/local-customization.md](./references/local-customization.md) for all invariants to preserve.
2. Resolve conflict markers in `quota-bar.js`, `quota-bar.css`, and `quota-bar.test.mjs` while keeping both upstream improvements (`upstreamSkin`, tier detection, etc.) and our embedded multi-pool detail card (`0 MutationObserver`).
3. Refresh the bundled patch and finish deployment:
   ```bash
   node ./scripts/sync.mjs export-patch
   node ./scripts/sync.mjs install
   ```

## Hard Safety Rules & Rollback

- **Never** pass `--allow-relaunch` or run `relaunch --force` / kill Antigravity from inside an active Antigravity agent conversation. If `verify` reports `cdpStatus === "missing_opt_in_flag"`, ask the user to restart Antigravity manually when idle.
- **Never** modify `chuanban`'s `core/` files or the host client's `app.asar`.
- **Sandbox note**: Run commands sandboxed first; only network operations (`git clone`, `git fetch`, `git ls-remote`) and host writes outside workspace (`~/.gemini/...`, `~/.config/systemd/user/...`, `~/.local/share/applications/...`) require sandbox bypass if blocked.
- **Rollback / Troubleshooting**:
  - Safe-mode check: `node ~/.gemini/antigravity/theme-patch/install.mjs verify --safe-mode`
  - Roll back Chuanban core: `node ~/.gemini/antigravity/theme-patch/install.mjs rollback`
  - Remove `quota-bar-pro` only (keep Chuanban built-in card): `node <reposDir>/ghang-antigravity-local-ui/install.mjs uninstall --modules quota-bar-pro`
  - Complete Chuanban uninstall: `node ~/.gemini/antigravity/theme-patch/install.mjs uninstall`

## Reference Docs

- [references/local-customization.md](./references/local-customization.md)
- [references/reusable-prompt.md](./references/reusable-prompt.md)
