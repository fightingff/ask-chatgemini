# Ask Chat Gemini

在 Codex 桌面端的内置浏览器中使用已登录的 Gemini 网页版。可以直接提问，也可以请 Gemini 分轮给出下一步，由 Codex 在本地执行、核验，并回报到同一个 Gemini 对话。

## 安装

在 Codex 中发送这条安装请求，下一回合即可调用技能。

> 用 `$skill-installer` 安装 `fightingff/ask-chatgemini` 的 `main` 分支（`--ref main`）。技能在仓库根目录（`--path .`），安装名为 `ask-chatgemini`。

首次使用时，在 Codex 内置浏览器登录 Gemini。已有登录状态可以复用。

## 使用

在 Codex 输入框里键入 `$` 并选择 `ask-chatgemini`，或在请求中直接写 `$ask-chatgemini`。

- **问答**。「用 `$ask-chatgemini` 在 Gemini 网页上比较这两种实现。」
- **接续对话**。「用 `$ask-chatgemini` 在网页上接着聊我在 Mac App 里开始的对话。搜索这个标题或关键词，再把执行结果发回去。」
- **协作**。「用 `$ask-chatgemini` 读取我指定的本地源码和测试，请 Gemini 给一个可验证的下一步。执行后把证据发回原对话。」
- **文件**。「用 `$ask-chatgemini` 分析这份本地 CSV。只发指定的行，最后把生成的 CSV 下载并在本地核验。」

技能会复用已核实的 Gemini 标签。若直接连接超时，可从已打开的信息流定位内置浏览器，再按帐号和对话找回原标签。发送中断后先找本轮新消息，避免重复提交。详见[连接恢复](references/ui-reference.md#连接恢复)。

## 信息流

```mermaid
flowchart LR
    U[用户指定任务和文件] --> A[Codex 本地读取]
    A -->|获准发送的节选或附件| G[Gemini 网页对话]
    G -->|下一步建议| C[Codex 本地执行与核验]
    C -->|验收结果| G
    G -->|生成文件| D[Codex 下载并核对]
    C --> U2[交付给用户]
    D --> U2
```

调用技能时，右侧打开本轮信息流。青色右箭头表示发给 Gemini，紫色左箭头表示回复，圆点表示本地操作。短流程居中，长流程可以横向浏览。点击阶段或使用独立的回放按钮，可查看该步的正文和附件。回看旧步骤时，新到的消息会加在轨道末尾。[示例回放](docs/flow.html) · [面板工作方式](references/flow-view.md)

## 适用范围

本地小文件可以直接读取正文或指定行。图片可粘贴到网页，原始附件可按当前浏览器的文件选择器能力上传，或从已授权的 Drive 中添加。Gemini 网页只收到任务中实际发送的内容，登录状态失效时需要本人处理。生成文件以下载到本地并通过核验为准。Gemini 网页与 Codex 各自按产品规则计量。

[技能入口](SKILL.md) · [页面操作](references/ui-reference.md) · [文件传输](references/file-transfer.md)

## 本地验证

运行 `python3 -B -m unittest discover -s tests` 可检查文件读取和回放写入。另有浏览器回归测试，可在装有 Node.js、Playwright 和 Chromium 的环境中运行 `node --test tests/flow-browser.cjs`。使用现有 Chrome 时可通过 `CHROME_BIN` 指定可执行文件。测试只打开本地 HTML，无需登录 Gemini。
