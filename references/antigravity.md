# 在 Antigravity 里请 Gemini 网页版参与讨论

## 安装与试用

在解压后的项目根目录执行任一命令。安装器只复制技能、脚本、引用文档和两个独立 HTML，使用 Python 3 标准库，不联网，不覆盖已有技能。可先加 `--dry-run` 查看目标路径。

```sh
# 当前用户的全部项目
python3 scripts/install_antigravity.py

# 或只为指定项目安装
python3 scripts/install_antigravity.py --workspace /path/to/project
```

全局目录为 `~/.gemini/config/skills/ask-chatgemini/`，项目目录为 `.agents/skills/ask-chatgemini/`。升级前把旧目录备份到技能搜索路径以外，避免发现同名副本。卸载时移走该技能目录即可。更多信息见 [Google 的技能文档](https://antigravity.google/docs/skills/)。

在 Antigravity App 的输入框里试试以下请求。第一条只展示离线案例，第二条会把引号内的虚构问题发到 Gemini 网页版。

> /ask-chatgemini 离线回放空闲卡设计讨论。不要连接 Gemini。

> /ask-chatgemini 只用内置浏览器问 Gemini 网页版「编辑器离线时，怎样用一句话区分已保存到本机和已同步？」只发一次，带回原文。不要传文件。

## 选择可用的浏览器

1. 确认当前可用的是 **Antigravity App 内置浏览器代理**。以工具说明或 Settings → Browser → Browser Actuation Rules 下的后端提示为准。Google 正逐步向使用个人账号的 App v2.30.0+ 开放此功能。能手动打开侧栏网页并不代表代理也能在其中操作。
2. 显示 `Requires Google Chrome`、未确认后端、使用 IDE、CLI 或远程工作区时，不自动调用 `/browser`。这些环境可能会连接用户日常 Chrome，或不支持本地浏览器。保留本地进度，交付可复制的提示和 [Gemini 网页](https://gemini.google.com/app)。用户可在自己的网页中发送，再把回复带回继续评审。没有网页回执时，明确说明未验证送达。不要启用远程调试、更改权限或改用 API。
3. 内置代理通过宿主提供的 `browser` 子代理工作。登录态按 Antigravity 账号单独保存。遇到登录、验证码或站点授权，走宿主的接管与继续流程。不要接收密码、验证码或 Cookie。浏览器子代理也可能消耗 Antigravity 用量。实际额度分别以 Antigravity 和 Gemini 网页显示为准。

参考 [内置浏览器及其适用范围](https://antigravity.google/docs/browser/)、[浏览器命令](https://antigravity.google/docs/commands/browser/) 和 [站点权限](https://antigravity.google/docs/ide/allowlist-denylist/)。

## 在线执行

- **主代理**在可写的本机私有运行目录内按[信息流说明](flow-view.md)记录进度。每次传入 `--host antigravity`，本地步骤用 `antigravity`，网页回复用 `gemini`。用宿主预览或交付本地文件链接。浏览器不能打开本地文件时继续网页任务，不把记录发到公网。示例中的 Codex 是历史案例角色。
- **浏览器子代理**只负责已授权的单轮网页动作。每轮明确给出新对话或已核对的对话链接、原消息片段、允许发送的完整草稿和附件、剩余发送次数以及完成标准。不要把整个工作区或完整历史交给子代理。只使用可见的页面控件，无需 Codex 的 `cua_repl` 或 `open_in_codex`。用户只要查询历史或用量时不发送消息。
- **回读与续聊**遵循[登录和定位对话](ui-reference.md#登录和定位对话)及[发送确认](ui-reference.md#发送一次并确认本轮结果)。要求子代理返回当前会话链接、实际送达的消息与附件状态、可见回复正文及是否完成。用同一网页对话接续追问。超时或换代理后先只读核实原对话，结果未明时不重发。仅有子代理自己的推断时不能当成 Gemini 网页答复。
- **核验**由主代理完成。对照本机实际文件和测试判断建议是否成立，记录完成或受阻。需要附件时，按[文件传输](file-transfer.md)只上传获准文件，核对本轮消息里的附件。未经授权不把材料改存到 Drive。

以下命令可用于创建第一步。`SKILL_DIR` 是技能目录，`RUN_PAGE` 是本次专用目录中的 `flow.html`。

```sh
python3 "$SKILL_DIR/scripts/flow_view.py" "$RUN_PAGE" antigravity '准备连接' --host antigravity --action '检查内置浏览器代理'
```
