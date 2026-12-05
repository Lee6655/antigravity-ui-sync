# antigravity-ui-sync

自包含、跨平台（Linux / macOS / Windows）的 **Google Antigravity 汉化、主题美化与多池配额卡片一键部署 / 同步升级 Skill**。

整合了两套社区项目与一份本地嵌入式多池配额卡片定制：
- **[Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)**：七段式皮肤、字体排版、中文汉化、底栏上下文胶囊与原生 `Token 统计` 插件。
- **[ghang/ghang-antigravity-local-ui](https://github.com/ghang/ghang-antigravity-local-ui)**：`remote-metrics` + `quota-bar-pro`。
- **内置定制补丁（[resources/ghang-embedded-card.patch](./resources/ghang-embedded-card.patch)）**：将原先悬停弹出的「模型配额」详情浮窗整块缩小并直接嵌入左下角侧边栏，同时展示 `Gemini`、`Claude / GPT`、`Argon` 等全部模型配额池与快捷按钮。

---

## 新机器一键安装

前置要求：**Node.js >= 22.0.0**（推荐 **`>= 22.13.0`** 以启用 SQLite 实时指标）与 **Git**。

### Linux / macOS
```bash
git clone https://github.com/Lee6655/antigravity-ui-sync.git ~/.gemini/config/skills/antigravity-ui-sync
node ~/.gemini/config/skills/antigravity-ui-sync/scripts/sync.mjs install
```

### Windows (PowerShell)
```powershell
git clone https://github.com/Lee6655/antigravity-ui-sync.git "$HOME\.gemini\config\skills\antigravity-ui-sync"
node "$HOME\.gemini\config\skills\antigravity-ui-sync\scripts\sync.mjs" install
```

> 可选参数：
> - `--dir <路径>`：自定义上游源码仓库存放目录（默认自动探测或放到 `~/.gemini/antigravity/ui-repos`）
> - `--install-fonts`：安装时顺带自动下载并注册 Anthropic / 更纱黑体字体

首次安装若当前 Antigravity 未携带 `--remote-debugging-port=0` 启动，安装完成后退出客户端重新打开一次即可注入生效。

---

## 日常检查与同步升级

```bash
# 仅检查上游是否有更新
node ~/.gemini/config/skills/antigravity-ui-sync/scripts/sync.mjs check

# 拉取两个仓库最新代码、合并本地嵌入式卡片定制、跑通单测并热重载生效
node ~/.gemini/config/skills/antigravity-ui-sync/scripts/sync.mjs upgrade
```

也可以在 Antigravity 对话中直接对 Agent 说：
> “请使用 `antigravity-ui-sync` 检查并更新汉化美化和配额卡片。”

若上游大幅改动导致补丁自动合并冲突（脚本会以退出码 `3` 停下），AI Agent 会按 [references/local-customization.md](./references/local-customization.md) 中的不变量自动完成冲突合并与单测验收。

---

## 卸载 / 回滚

```bash
# 仅卸载配额扩展，退回船板内置手动卡片
node ~/.gemini/antigravity/ui-repos/ghang-antigravity-local-ui/install.mjs uninstall --modules quota-bar-pro

# 彻底卸载船板主题与汉化（还原官方原貌）
node ~/.gemini/antigravity/theme-patch/install.mjs uninstall
```
