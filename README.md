# Ask Chat Gemini

[**交互演示**](https://fightingff.github.io/ask-chatgemini/#review) · [**完整回放**](https://fightingff.github.io/ask-chatgemini/flow.html) · [**English demo**](https://fightingff.github.io/ask-chatgemini/?lang=en) · [**安装**](#安装)

让 Codex 和 Gemini 各自判断，带着分歧回到同一个对话，再用本地测试核对结果。

A Codex desktop skill for second opinions from Gemini Web. Review screenshots, challenge a decision, test a change locally and bring evidence back to the same chat. [Try an interactive case](https://fightingff.github.io/ask-chatgemini/?lang=en#review) without signing in.

[![Ask Chat Gemini 交互展示站](docs/site/preview.png)](https://fightingff.github.io/ask-chatgemini/)

## 先看一次真实分歧

做 [ssh-gputop](https://github.com/fightingff/ssh-gputop) 时，Gemini 建议给空闲卡画一整条绿边。Codex 提了一个反例，四五张卡同时亮起，会不会比选中框更抢眼？最终采用了两格短边。Gemini 也指出短边在高卡片上可能不够显眼。

[先选一版，再看双方的理由](https://fightingff.github.io/ask-chatgemini/#review)。案例是匿名重绘和讨论摘要，网站只在本地浏览器中回放，不会替你向任何模型发消息。

## 安装

将以下请求发送给 **Codex 桌面端**。已安装旧版时，请先让 Codex 备份本地改动并对照新版更新。

```text
用 $skill-installer 从 https://github.com/fightingff/ask-chatgemini 安装技能，分支 main，路径 .，安装名 ask-chatgemini。
```

安装完成后开新对话，输入 `$ask-chatgemini`。如果尚未出现，重启 Codex。在线使用需要内置浏览器和 Gemini 网页登录。录制与导出需要 Python 3。两端用量按各自产品规则计算。

**First run** — In Codex desktop, ask `$skill-installer` to install `fightingff/ask-chatgemini` with `--ref main --path . --name ask-chatgemini`. Start a new chat, restart Codex if needed, then sign in to Gemini Web inside the built-in browser. Only share material you are authorized to send.

### 直接试用

**离线** · 安装后发送这段，也可以直接打开下载目录中的 [docs/review.html](docs/review.html)。

> 用 $ask-chatgemini 离线演示两轮交叉评审。只打开本地互动示例，不联系 Gemini，不读取项目。

**在线** · 用一道虚构题试跑，无需上传项目或截图。

> 用 $ask-chatgemini 做两轮交叉评审。自动保存时显示 A「保存」还是 B「已保存」？只发送这道虚构题和相关追问，先独立判断，再请 Gemini 用断网举反例，最后给一句文案和一个验收办法。不读取项目。

## 用法

| 任务 | 在 Codex 中输入 |
| --- | --- |
| 第二意见 | 用 `$ask-chatgemini` 请 Gemini 单独审阅下面这段提案，指出最脆弱的假设。只问一轮。 |
| 设计复查 | 用 `$ask-chatgemini` 看我指定的匿名截图，双方先独立判断。按我的要求改好并用相同视口复测，把脱敏后的新版图发回原对话复查。 |
| 本地验证 | 用 `$ask-chatgemini` 把我贴出的公开函数交给 Gemini 找边界条件。在本地补测试，只回传通过或失败的结论。 |
| 接续会话 | 用 `$ask-chatgemini` 在网页上接着聊我在 Mac App 开始的对话。按我提供的标题找到对应会话后再追问。 |
| 文件往返 | 用 `$ask-chatgemini` 分析这份脱敏 CSV，只发指定行，下载输出后核对列名和记录数。 |
| 分享复盘 | 用 `$ask-chatgemini` 将我指定的本地 flow.html 导出一份脱敏回放。只保留步骤编号、角色和操作类型，不发布。 |

双模型可以意见一致。第二轮会检查双方共同遗漏的情况。只想听意见时不需要让 Codex 改项目。[评审流程](references/review.md) · [更多提示词](references/prompt-spec.md)

## 可视化回放

[![交叉评审的信息流和回放控制](docs/site/flow.png)](https://fightingff.github.io/ask-chatgemini/flow.html)

青色代表 Codex，紫色代表 Gemini。两端的光点沿消息方向移动。阅读长回复时点「专注阅读」收起动效，回看时点「最新」跳回当前进度。也可以拖动进度、按空格暂停或调节倍速。若桌面端不支持打开本地文件，可从输出路径手动打开。在线任务遇到连接中断时，会优先核对原对话里的发送状态，避免重复提交。[信息流](references/flow-view.md) · [连接恢复](references/ui-reference.md#连接恢复)

## 隐私和分享

发给 Gemini 的问题、截图或文件会离开本机。请只选获准的材料并先脱敏。原始回放可能包含消息全文、附件和文件路径。请勿将它或运行目录直接公开。

在技能目录运行下面的命令，生成独立的离线副本。默认只保留角色、序号和操作类型。可选公开摘要由你逐条核对，工具不会自动替你删除摘要中的秘密。

```sh
python3 scripts/share_review.py ./run/flow.html ./review-public.html
```

[导出说明](references/share.md) · [文件传输](references/file-transfer.md) · [技能入口](SKILL.md)

## 本地验证

```sh
python3 -B -m unittest discover -s tests
node --test tests/*.cjs
```

网页回归测试需要 Node.js、Playwright 和独立 Chromium 环境。测试使用本地页面和虚构数据，不会登录 Gemini。

项目保留与 [cjlworld/ask-chatglm](https://github.com/cjlworld/ask-chatglm) 的 Fork 关系。由社区独立维护，与 OpenAI 和 Google 无官方关联。
