# 信息流面板

这是本技能的默认启动步骤。在访问 Gemini 前创建并打开本轮页面，即使当下还在等浏览器连接也能展示状态。Gemini 网页对话继续使用其自己的标签。仅需演示时同样打开面板，使用技能目录下的 `docs/flow.html`。

1. 在本机临时目录创建本轮专用目录。用户指定输出位置时，可以改用该位置。以下命令中的 `SKILL_DIR` 指含 `SKILL.md` 的安装目录，`RUN_PAGE` 指该专用目录内的 `flow.html`。

   ```sh
   python3 "$SKILL_DIR/scripts/flow_view.py" "$RUN_PAGE" codex '准备连接' --action '定位 Gemini 网页对话'
   ```

2. 读取脚本输出的 `file://` 地址，调用 Codex 的面板工具（当前为 `open_in_codex`），参数使用 `{"placement":"right","target":{"type":"browser","url":"<file:// 地址>"}}`。聊天隐藏时，沿用工具已排队的打开操作。若只有内置浏览器工具，按其当前文档在专用标签打开。面板打开失败时继续原任务，交付时附本轮页面的本地链接。
3. 每完成一个有意义的动作，再调用脚本追加到同一页面。标题写操作，用 `--action`、`--data` 和 `--check` 记录必要的结果。确认发生传输后再用 `--edge` 标出传输内容。生成中或送达未明时写当前观测。
4. 每次确认发送后，用 `codex` 加 `--message-file` 写入这轮实际送达的完整文字。读完答复后，用 `gemini` 加同一参数写入完整可见正文，保留换行和代码块。面板在时间轴下只展示选中的阶段。参数接受 UTF-8 文件路径，或用 `-` 从标准输入接收。

   ```sh
   printf '%s' "$CONFIRMED_TEXT" | python3 "$SKILL_DIR/scripts/flow_view.py" "$RUN_PAGE" codex '发送消息' --edge '提示词' --message-file -
   ```

   面板只记录本轮交互，并存放在本机运行目录。敏感内容按用户指定范围处理，需要省略时在正文中标明。附件和对应消息写在同一步。用 `--attachment` 记录获准的本地文件，可嵌入 4 MiB 以内的 PNG、JPEG、WebP 或 GIF 预览。仅知道网页上的附件名时用 `--attachment-name`。剪贴板传图有重新编码时，注明预览来自发送前原图。
5. 最后一次写入用 `--status done` 或 `--status blocked` 标记结果。运行期间保留同目录的 `flow-version.js`、`flow.js` 和脚本按需生成的 `flow-step.js`。版本通知指出有新步骤时，页面可只取新增的一步。错过多步、增量文件缺失或版本过期时，页面读取完整记录。隐藏页面会暂停轮询。停在末尾时自动跟随新步骤，正在回看或选中文字时保留阅读位置。浏览器限制同目录脚本读取时，刷新 `flow.html` 可看到已保存的记录。结束后单独打开这个 HTML，也能离线回看。
