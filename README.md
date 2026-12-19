# Ask Chat Gemini

[**交锋剧场**](https://fightingff.github.io/ask-chatgemini/flow.html?view=cinema) · [**为什么改主意？**](https://fightingff.github.io/ask-chatgemini/flow.html?view=turn) · [**3D 语音互动**](https://fightingff.github.io/ask-chatgemini/flow.html) · [**交互演示**](https://fightingff.github.io/ask-chatgemini/#review) · [**English demo**](https://fightingff.github.io/ask-chatgemini/?lang=en) · [**安装**](#安装)

在 **Codex 或 Antigravity** 里请 **Gemini 网页版** 看图、审代码、互相挑刺，把分歧和本地验证放在一起回看。

**Gemini 网页版和 Antigravity 的基础额度分开计算。** 网页端回答按 Gemini 的使用限额计算。Antigravity 调用浏览器代理和执行任务仍可能消耗自己的额度。超额 AI 点数另计，请检查账号设置。[Google One 用量说明](https://support.google.com/googleone/answer/16287445?hl=zh-Hans) · [Antigravity 方案](https://antigravity.google/docs/plans/)

A skill for Codex desktop and Antigravity App. Get second opinions from Gemini Web. Review screenshots, challenge a decision, test a change locally and bring evidence back to the same chat. [Try an interactive case](https://fightingff.github.io/ask-chatgemini/?lang=en#review) without signing in.

[![在交锋剧场回看两轮设计评审](docs/site/cinema.png)](https://fightingff.github.io/ask-chatgemini/flow.html?view=cinema)

## 交锋剧场

在工作台点「剧场」或输入「打开剧场」。每次发言都会切换镜头，青蓝和紫色光流对应当前宿主和 Gemini。按住黑洞中心蓄力，松开跳到下一步。左侧和右侧的名字会跳到该角色的下一次发言。「读原文」回到同一条记录。

- 拖动改变角度，滚轮缩放，双击复位。按 `1`、`2`、`3` 切换机位，空格播放或暂停，方向键切换发言，`H` 隐藏或恢复界面，`Esc` 返回。
- 配乐默认关闭。开启后，本机合成器会跟随角色与动作切换乐句。画面由 WebGL 实时绘制，不支持时切换到 Canvas 2D。
- 在[匿名评审演示](https://fightingff.github.io/ask-chatgemini/flow.html?view=cinema)点「短片」，本地生成约 17 秒的无声竖屏视频，预览后可保存。浏览器需支持画布录制与视频编码。此入口仅用于内置匿名示例，私人记录不提供录制。

## 先看一次真实分歧

做 [ssh-gputop](https://github.com/fightingff/ssh-gputop) 时，Gemini 建议给空闲卡画一整条绿边。Codex 提了一个反例，四五张卡同时亮起，会不会比选中框更抢眼？最终采用了两格短边。Gemini 也指出短边在高卡片上可能不够显眼。

[先选一版，再看双方的理由](https://fightingff.github.io/ask-chatgemini/#review)。案例是匿名重绘和讨论摘要，网站只在本地浏览器中回放，不会替你向任何模型发消息。

## 安装

### Codex

将以下请求发送给 **Codex 桌面端**。已安装旧版时，请先让 Codex 备份本地改动并对照新版更新。

```text
用 $skill-installer 从 https://github.com/fightingff/ask-chatgemini 安装技能，分支 main，路径 .，安装名 ask-chatgemini。
```

安装完成后开新对话，输入 `$ask-chatgemini`。如果尚未出现，重启 Codex。在线使用需要内置浏览器和 Gemini 网页登录。录制与导出需要 Python 3。两端用量按各自产品规则计算。

**First run** — In Codex desktop, ask `$skill-installer` to install `fightingff/ask-chatgemini` with `--ref main --path . --name ask-chatgemini`. Start a new chat, restart Codex if needed, then sign in to Gemini Web inside the built-in browser. Only share material you are authorized to send.

### Antigravity

在[下载的源码](https://github.com/fightingff/ask-chatgemini/releases/latest)根目录执行。安装程序只复制技能运行所需文件，不覆盖已有目录。

```sh
python3 scripts/install_antigravity.py
```

在 Antigravity App 新对话输入以下内容。

> /ask-chatgemini 只用内置浏览器问 Gemini 网页版「自动保存应该显示保存还是已保存？」只发送这一个问题。把两种文案的利弊带回来。

全局安装位置为 `~/.gemini/config/skills/ask-chatgemini/`。个人账号的 App v2.30.0+ 逐步开放内置浏览器代理，请在 Settings → Browser 核对。若只提供个人 Chrome 或无法确认，技能保留提示词供手动使用。IDE 和 CLI 不会自动连接个人 Chrome。[安装与执行说明](references/antigravity.md) · [Google 浏览器文档](https://antigravity.google/docs/browser/)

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

## 3D 语音互动

拖动双星旋转视角，滚轮或双指缩放，双击复位。点麦克风说一句，或在指令栏打字。点问号可以开始连续对话，最多 90 秒。说「结束对话」或按 Esc 退出。

**找出改变方案的那一句。** 打开[两轮设计评审的分歧](https://fightingff.github.io/ask-chatgemini/flow.html?view=turn)，就能看到为什么通高绿边可能会干扰选中框。点右侧的建议看上下文，或者输入「查找 绿边」「还有什么没验证」。每次最多摘出三条相关原文，结果来自当前记录的字词匹配，可能漏掉隐含的分歧。

**[对照两次回答](https://fightingff.github.io/ask-chatgemini/flow.html?view=pair)**。点 Gemini 名字只看它的发言。选中第一轮，点「对照」固定它，另一栏会显示第二轮。也可以点时间轴更换对照的步骤。点「返回原处」可恢复之前的步骤与筛选。对照和检索期间，新消息会追加到时间轴，阅读位置保持不动。

试试「播放第二轮」「只看 Gemini 的回复」「下一步」「朗读当前消息」「最后选了什么」。面板用内置短句训练一个轻量 TF-IDF 最近邻分类器，支持 28 种操作。听不明白时会要求换个说法。所有动作都限定在当前面板，真实提问仍通过宿主技能发送。

意图分类在本机完成。浏览器语音识别可能需要联网，页面会先询问。朗读只用本机音色，缺少支持时可以继续用文字。

[![定位两轮交叉评审的分歧](docs/site/flow.png)](https://fightingff.github.io/ask-chatgemini/flow.html?view=turn)

青色代表 Codex 或 Antigravity，紫色代表 Gemini。两端的光点沿消息方向移动。阅读长回复时点「专注阅读」收起动效，回看时点「最新」跳回当前进度。也可以拖动进度、按空格暂停或调节倍速。若桌面端不支持打开本地文件，可从输出路径手动打开。在线任务遇到连接中断时，会优先核对原对话里的发送状态，避免重复提交。[信息流](references/flow-view.md) · [连接恢复](references/ui-reference.md#连接恢复)

## 隐私和分享

发给 Gemini 的问题、截图或文件会离开本机。请只选获准的材料并先脱敏。原始回放可能包含消息全文、附件和文件路径。请勿将它或运行目录直接公开。

在技能目录运行下面的命令，生成独立的离线副本。默认只保留角色、序号和操作类型。可选公开摘要由你逐条核对，工具不会自动替你删除摘要中的秘密。

```sh
python3 scripts/share_review.py ./run/flow.html ./review-public.html
```

[导出说明](references/share.md) · [文件传输](references/file-transfer.md) · [技能入口](SKILL.md)

## 本地验证

```sh
python3 -B scripts/build_panel.py --check
python3 -B -m unittest discover -s tests
node --test tests/*.cjs
```

修改 `ui/*.js` 后运行 `python3 scripts/build_panel.py` 更新独立的 `docs/flow.html`。网页回归测试需要 Node.js、Playwright 和独立 Chromium 环境。测试使用本地页面和虚构数据，不会登录 Gemini。

项目保留与 [cjlworld/ask-chatglm](https://github.com/cjlworld/ask-chatglm) 的 Fork 关系。由社区独立维护，与 OpenAI 和 Google 无官方关联。
