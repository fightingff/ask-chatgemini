const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(path.join(__dirname, '..', 'ui', 'intent.js'), 'utf8');
const interpret = vm.runInNewContext(source + '; interpretIntent');

function expect(input, action, value) {
  const result = interpret(input);
  assert.equal(result.action, action, input);
  assert.equal(result.value, value, input);
  assert.ok(result.confidence <= 1 && (action === 'unknown' ? result.confidence === 0 : result.confidence > .5));
}

test('natural paraphrases and mixed Chinese/English across the intent set', () => {
  const phrases = {
    play:'请接着播吧', pause:'请先暂停一下', next:'切到下一条消息', prev:'看上一条消息',
    first:'我要从头开始', last:'跳到最后', gemini:'我想看看 Gemini 的回答', codex:'只显示 Codex 回答',
    all:'切回全部', read:'读一下当前回复', stopVoice:'声音静音', focus:'开启专注阅读模式',
    scene:'回到双星界面', reset:'重置一下视角', spin:'星球转动起来', freeze:'先暂停旋转',
    zoomIn:'画面拉近一点', zoomOut:'镜头远一点', review:'切到交叉评审', ask:'切到问答模式',
    work:'切换到协作模式', files:'切换文件模式', help:'这个怎么用', status:'现在是谁在说话',
    summary:'你们最后选了哪个'
  };
  for (const [action, phrase] of Object.entries(phrases)) expect(phrase, action);
  expect('快进到第十步', 'step', 10);
  expect('我想看第二轮的讨论', 'round', 2);
  expect('调为一点五倍速', 'speed', 1.5);
});

test('numeric slots, polite requests and speech punctuation', () => {
  expect('播放第二轮。', 'round', 2);
  expect('只看 Gemini 的回复', 'gemini');
  expect('上一轮', 'prev');
  expect('下一步', 'next');
  expect('最后一条', 'last');
  expect('第一轮', 'round', 1);
  expect('请跳到第２３步', 'step', 23);
  expect('第九十九条', 'step', 99);
  expect('Please jump to step 4!', 'step', 4);
  expect('Play the second round', 'round', 2);
  expect('开启3D场景', 'scene');
  expect('请问现在到哪一步了？', 'status');
  expect('两倍速', 'speed', 2);
  expect('1.5x', 'speed', 1.5);
  expect('半倍速', 'speed', .5);
  expect('原速', 'speed', 1);
});

test('abstain on negation, collisions, malformed values and unrelated requests', () => {
  for (const phrase of [
    null, false, [], '', '   ', '你好', '放大'.repeat(100), '今天会下雨吗？', '你是谁',
    '不要播放', '别切下一步', '不想看 Gemini', '不要停止播放', '请别再朗读了', "Don't zoom in",
    '下一步，然后暂停', '放大或者缩小', '放大缩小', '上一条还是下一条', '播放然后暂停', '先旋转再跳到第三步',
    '只看 gemini 和 codex', 'play and pause', '播放第2轮第3步', '第二轮或第三轮', '第三十十步',
    '第0步', '1.5步', '第-2步', '三倍速', '0.25倍速', '25', '1.5', '1.5.5倍速',
    '帮我写代码', '打开网站', '执行命令', '请删除文件', 'send to Gemini', 'play music',
    '请把文件发给 Gemini', '问一下 Gemini 怎么做动画', '帮我发消息给 Codex', '播放电影', '打开文件管理器'
  ]) expect(phrase, 'unknown');
});
