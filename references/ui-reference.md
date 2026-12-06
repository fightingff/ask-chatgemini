# chatglm.cn UI 参考与排错

只在与页面交互出问题时读这份文件。选择器基于 2026-10 的线上构建（Element-Plus）。

## 选择器

| 用途 | 选择器 / 调用 |
| --- | --- |
| 当前模型 + 思考强度 | `.think-label-think`，取其 `closest("div").innerText` → 例如 `GLM-5.3极致` |
| 打开模型/强度面板 | 点击 `.think-label-think` |
| 模型行 | `.think-mode-list > .think-mode-item`（第 0 行 `GLM-5.3`，第 1 行 `GLM-Flash`，副标题 `5.3-Flash，回复速度快`） |
| 展开思考强度子菜单 | 点击 `.item-think`（“思考强度”标签本身） |
| 思考强度行 | `.think-submenu > .think-mode-item`（`快速` / `深度` / `极致`，极致副标题 `全力推理，耗时更长`） |
| 联网模式开关 | `.think-mode-switch`（`is-checked` 表示开启） |
| 输入框 | `textarea`（第一个；线上类名 `scroll-display-none`） |
| 答案文本 | 最后一个 `.answer-content-wrap:not(.text-advance-thinking)` |
| 检索进行中 | 可见的 `.search-loading-container` / `.loading-text`（文本"搜索中..."） |
| 新会话 | `.new-session`（侧边栏折叠成图标后文本消失，只有这个类仍可见）；文本 `新对话` 只作兜底 |
| 未登录标志 | 侧边栏文本 `登录`；已登录则显示 `用户_xxx 积分 N` |

## 坑位

1. **弹层关闭后隐藏节点仍在 DOM。** 判断"面板是否打开"必须用 `:visible`（如 `.think-mode-list:visible`）或 `isVisible()`；用 `count() === 0` 是恒假。弹层外层 `.el-popper` 的 `getBoundingClientRect()` 恒为 0，也不能用来判断可见性，要看它的子元素。
2. **思考强度是子菜单。** 点整行 `.think-mode-item.has-submenu` 会开/关切换，必须点内部标签 `.item-think`，再点 `.think-submenu` 里的行。
3. **点击后留时间。** 改模型/强度每次点击后等 700-800ms；太快会静默丢选择（点到了但状态没变）。
4. **清空输入框不要用 `fill("")`。** 会触发站点的剪贴板逻辑并抛错（`Browser Use encountered an error interacting with this webpage's clipboard`）。用 `click()` → `Control+a` → `Delete`。`fill(新问题)` 本身会整段替换，所以只在需要确保空框时清。
5. **`playwright.evaluate` 是只读沙箱。** 没有 `fetch`、`performance`、`localStorage`，不能派发事件；点击只能走 locator API。
6. **没有 `hover()`。** 这套 Playwright surface 不含 hover，别依赖悬停触发的 UI。
7. **站点没有 WebMCP 工具。** `capabilities.get("webmcp").fetchTools()` 返回空，别走那条路。
8. **多行 Markdown 可直接写入。** 实测 `fill()` 灌入 56 字符含 7 个换行与代码围栏，读回完全一致。
9. **别用无障碍树。** `cua.getTab` / `cua.createBrowserTab` / `getAXState()` 都会回传整棵树（约 1.5k-2.5k token），是这个流程最大的 token 开销来源。
10. **侧边栏会折叠。** 默认视口 660x696 下侧边栏只剩图标，`getByText("新对话")` 会报 `no_visible_match`（元素存在但不可见）。用 `.new-session`（图标态也可见）。
11. **`cua_repl` 默认 30 秒超时。** 一轮完整问答（切模型 + 生成）实测 30-60 秒，长思考会更久。统一传 `timeout_ms: 600000`（10 分钟），驱动内的答案等待上限同为 600 秒；被截断时问题其实已经发出，页面会继续生成，但 REPL 变量全部丢失。
12. **点击不生效时先看有没有残留遮罩。** 页面出现 `.el-overlay` / `.el-dialog` 时按一次 `Escape` 再操作。
13. **`.answer-content-wrap` 不是答案专属容器。** 思考过程也挂在同一个类上，此时元素额外带 `text-advance-thinking`。读取必须用 `.answer-content-wrap:not(.text-advance-thinking)`；用"最后一个 `.answer-content-wrap` 文本稳定 2 秒"判定完成会**在思考阶段提前返回思考文本**（实测踩到：只回 46 字的思考片段）。
14. **联网检索会拉长思考阶段。** 任务涉及外部事实时站点会自己联网（界面显示"搜索中... N 个来源"），此时 `.search-loading-container` / `.loading-text` 可见。完成判定要同时满足：无可见 loading 指示 + 答案文本连续 3 次不变（比 2 次稳）。生成结束后 `.answer-content-wrap` 会累积多个（实测 8 个：思考 1 个 + 分段答案），取最后一个即最终答案。

## 联网模式

站点默认开启，且**界面上没有可点的开关**，不需要（也无法）按需切换：

- `.think-mode-switch` 恒为 `is-checked`；它所在的 `.el-popper.custom-pop` 是 `display: none`。
- 该弹层内容为 `联网模式 + 任务 + 研究报告 + PPT制作 + 数据分析 + 创意海报 + 网页应用`，是工具列表模板，不是可交互面板。
- 可见的工具行只有 `任务 / 研究报告 / PPT制作 / 数据分析 / 更多`（`.model-select-container .model-select-item`），点击 `更多` 只弹出 `创意海报 / 网页应用`。
- 试过：加宽视口到 1440x900、点 `更多`、点模型面板、点模型行的 `更多`（`.model-select-item.more-select-item`）——开关始终不可见且保持 `is-checked`。
- 因此驱动里只**读**状态并输出 `web=on/off`，不做点击。

## 排错流程

1. 先只查状态，不重跑整个流程：

```js
const br = await agent.browsers.get("2");
const tab = await br.tabs.get((await br.tabs.list()).find((t) => /chatglm\.cn/.test(t.url || "")).id);
nodeRepl.write(await tab.playwright.evaluate(() => JSON.stringify({
  chip: document.querySelector(".think-label-think")?.closest("div")?.innerText.replace(/\s+/g, ""),
  textareas: document.querySelectorAll("textarea").length,
  answers: document.querySelectorAll(".answer-content-wrap").length,
  modelRows: document.querySelectorAll(".think-mode-list > .think-mode-item").length,
  loggedIn: /积分/.test(document.body.innerText)
})));
```

2. 页面结构变了（`modelRows` 或 `textareas` 为 0）：用一次带 `:visible` 过滤的 `evaluate` 枚举实际类名，改完选择器后同步更新本文件。
3. 答案取不到：确认是 `未登录`、还是 `仍在生成`（末尾 `.answer-content-wrap` 文本还在变长）、还是选择器失效。
4. 需要截图确认布局时用 `tab.getScreenshot()`，不要用 `getAXState()`。

## 实测记录

- 2026-10-11：单调用全流程成功，一次调用约 18s，输出约 50 token；`chip=GLM-5.3极致`，答案完整返回。
- 2026-10-11：强制切到 `GLM-Flash极致` 后，驱动自动纠正回 `GLM-5.3极致`。
- 2026-10-11：`tabs.new()` + `goto()` 静默开页可用（不打印无障碍树）。
- 2026-10-11：思考强度子菜单、模型行点击、多行 Markdown 写入均验证通过。
- 2026-10-11：默认视口 660x696 下侧边栏为图标态，`.new-session` 可见、文本 `新对话` 不可见；一轮真实问答实测 30-60s，超时统一设 10 分钟。
- 2026-10-11：完整驱动验收通过——55s 返回，`model=GLM-5.3极致 web=on`，含代码围栏的 Markdown 提问正常（答案 141 字）。
- 2026-10-11：纠偏分支验收通过——强制 `GLM-Flash极致` 后开新会话仍是 Flash，驱动自动改回 `GLM-5.3极致`。
- 2026-10-11：调研类提问（触发站点联网检索）暴露完成判定 bug——思考文本被当答案返回；已改为排除 `text-advance-thinking` + 排除可见 loading + 连续 3 次不变，实测返回 918 字完整答案。

## 成本参考

| 方式 | 调用次数 | 输出 token |
| --- | --- | --- |
| 本 skill（单调用驱动） | 1 | ≈50（+ 你写的脚本） |
| 无障碍树逐步操作 | 3-4 | 6k-10k |
