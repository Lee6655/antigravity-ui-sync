# Local Customization Invariants (`ghang-antigravity-local-ui`)

When merging upstream `ghang/ghang-antigravity-local-ui` updates into our local working tree, preserve **all** of the following invariants alongside upstream fixes (such as `upstreamSkin` neutralization, tier-upgrade detection, and new theme presets):

## 1. `quota-bar.js`

- **Pure helpers inside `/* QUOTA_BAR_LOGIC_START */ ... /* QUOTA_BAR_LOGIC_END */`**:
  - `orderSidebarGroups(groups)` — returns `[globalGroup, ...others]` deduplicated so `Gemini` renders first, followed by independent pools (`Claude / GPT`, `Argon`, etc.).
  - `collectGroupDisplayBuckets(group, isZh = true)` — returns buckets in canonical order (`weekly`, `5h`, then any remaining buckets).
- **Shared card renderer `populateQuotaCardContent(container, { embedded = false })`**:
  - Used by both `#ag-quota-tooltip` (`embedded: false`) and `#ag-sidebar-quota-btn[data-embedded-card="1"]` (`embedded: true`).
  - Renders `.ag-qb-tt-head` (title + tier badge + masked email only when `!embedded` + working `.ag-qb-icon-btn` refresh button calling `fetchQuota(true)`).
  - Iterates `orderSidebarGroups(quotaState.groups)` so **all** quota pools render with `.ag-qb-pool-card`, `data-active="1"` on the active pool, `title` set to `g.description`, `当前`/`Active` badge, progress bars or rings (`22px` when `embedded`, `28px` when floating), and reset countdowns.
  - Renders `.ag-qb-tt-foot` with updated clock and working `模型与用量` (`openModelsSettingsTab()`) and `Token 统计` (`window.__ag_open_token_analytics_tab()`) buttons; only calls `closeTooltip()` on click when `!embedded`.
- **`bindTriggerInteraction(el, anchorKind)`**:
  - When `anchorKind === 'sidebar' && el.getAttribute('data-embedded-card') === '1'`, ignores outer `click`, `keydown`, `mouseenter`, and `mouseleave` so the embedded card never spawns a duplicate `#ag-quota-tooltip`.
- **`renderSidebarWidget()`**:
  - Keeps **narrow sidebar (`sidebarCompact === true`)** and **`compact` (极简) style** working identically (removes `data-embedded-card`, restores `role="button"` and `tabindex="0"`, sets `data-multi="1"` in multi-pool `compact` mode while preserving `.ag-qb-compact-ring-btn`).
  - For **`bar`** and **`ring`** styles in expanded sidebar: sets `data-embedded-card="1"`, removes `role`/`tabindex`, closes any sidebar-anchored `#ag-quota-tooltip`, and calls `populateQuotaCardContent(btn, { embedded: true })`.
- **Hard constraint**: Keep **`0 MutationObserver`** in `quota-bar.js` (enforced by unit test).

## 2. `quota-bar.css`

- Scope tooltip child rules (`.ag-qb-tt-head` through `.ag-qb-link-btn`) using `:is(#ag-quota-tooltip, #ag-sidebar-quota-btn[data-embedded-card="1"])` (keep `#ag-quota-tooltip` present for CSS tests).
- Keep upstream's `v6.3.2+` prism-sweep neutralization block (`#ag-sidebar-quota-wrap:not([data-ui-skin="upstream"]) ...`) intact.
- Place the `#ag-sidebar-quota-wrap:not([data-compact="1"]) #ag-sidebar-quota-btn[data-embedded-card="1"]` scaled-down override rules **after** the neutralization block, and ensure outer card hover sets `box-shadow: none; transform: none;` with `cursor: default`.
- Keep `.ag-qb-compact-row`, `.ag-qb-compact-mini-ring`, and `.ag-qb-compact-pool` styles for multi-pool `compact` mode.
- Keep CSS braces balanced and all upstream theme selectors intact.

## 3. `quota-bar.test.mjs`

- Export `orderSidebarGroups` and `collectGroupDisplayBuckets` from `loadLogicHelpers()`.
- Keep all upstream tests (including tier-upgrade detection and `upstreamSkin` toggle) plus the `multi-pool sidebar card displays Gemini, Claude / GPT (Opus), and Argon in bar, ring, and compact modes` test verifying:
  - `data-embedded-card="1"` in `bar` & `ring` modes
  - Embedded header, footer buttons, and all pool values (`Gemini`, `Claude / GPT`, `Argon`)
  - Outer hover/click does not open `#ag-quota-tooltip`
  - Embedded `.ag-qb-icon-btn` refresh click triggers `fetchQuota(true)`
  - `compact` mode removes `data-embedded-card`, sets `data-multi="1"`, and preserves `.ag-qb-compact-ring-btn`
