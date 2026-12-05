# Reusable Prompts (Portable)

## 1. Short Prompt (when `antigravity-ui-sync` Skill is installed)

```text
请使用 antigravity-ui-sync 技能，帮我在当前机器一键安装（或检查更新/同步升级）Antigravity 的船板汉化美化补丁（chuanban-antigravity-theme-patch）和配额插件（ghang-antigravity-local-ui），务必保留左下角嵌入式多池配额详情卡片定制，跑通单测并验收注入状态（不要强杀当前 Antigravity 会话）。
```

## 2. Standalone Prompt (works on any machine without the Skill)

```text
请帮我在当前机器检查并安装/升级 Google Antigravity 的两套美化、汉化与配额工具（跨平台兼容 Linux / macOS / Windows）：

1. 仓库准备（优先复用已有目录，否则克隆到 ~/.gemini/antigravity/ui-repos）：
   - 主补丁：https://github.com/Anarcadia/chuanban-antigravity-theme-patch.git
   - 配额扩展：https://github.com/ghang/ghang-antigravity-local-ui.git

2. 执行步骤：
   - 若本地已有更新需求，先对比本地与远端 HEAD；
   - 拉取/更新 chuanban-antigravity-theme-patch 后运行 `node install.mjs install --no-auto-relaunch`（严禁强杀或重启当前 Antigravity 对话进程）；
   - 对 ghang-antigravity-local-ui 若已有本地定制先备份并 `git stash`，拉取 `origin/main` 后 `git stash pop`（或若提供了 `ghang-embedded-card.patch` 则用 `git apply --3way` 应用），确保同时保留上游最新修复和「左下角缩小版嵌入式多池配额详情卡片」（`data-embedded-card="1"`，直接展示 Gemini / Claude / GPT / Argon 等全部分组、刷新按钮及底栏 `模型与用量` / `Token 统计` 按钮，保持 `0 MutationObserver`）；
   - 运行 `node --test install.test.mjs quota-bar.test.mjs remote-metrics.test.mjs` 确认全部通过；
   - 执行 `node install.mjs install --all --json`（必须带 `--all` 启用 `quota-bar-pro` 接管主仓内置手动卡片），再运行 `status --json` 与 `~/.gemini/antigravity/theme-patch/install.mjs verify` 验证注入状态与版本号。
```
