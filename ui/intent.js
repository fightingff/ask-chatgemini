// Offline, closed-set speech intent model. Train once from the bundled utterances.
// No microphone, history, network or command execution is used here.
const interpretIntent = (() => {
  const corpus = {
    play: '播放|放一遍|播一遍|开始|继续|播一下|接着放|继续播放|开始播放|开始回放|继续回放|继续刚才的讨论|往下播|自动播放|播放记录|play|continue|resume|start replay',
    pause: '暂停|停|停止|停下|等一下|稍等|先停一下|暂停播放|暂停回放|停一下播放|停止播放|暂停一下|pause|stop|hold on',
    next: '下一步|下个|下一条消息|下一个|播放下一步|下一条|下一页|下条消息|下条回复|下一段|下一轮|往下翻|往后走|看后一个|继续下一步|跳到下一步|next|next step|next message|go forward',
    prev: '上一步|上个|上一条消息|上一个|上一条|上一页|上条消息|上条回复|上一段|上一轮|上轮|往上翻|退一步|往回走|回到上一条|看上一个|previous|back|go back|previous step',
    first: '从头开始|从头开始播放|从头播放|从头回放|从头再播|回到开头|从头来|回到最开始|第一条消息|从头再来|回到起点|最前面|first|first step|start over|restart',
    last: '最后一步|最后一条|最后一轮|跳到末尾|跳到结尾|看最后|最新|回到最新|跟上最新消息|最新一条|最新一条消息|跳到最后一步|last|last step|latest|go to end',
    step: '第#步|第#条|第#段|第#个步骤|第#条消息|看第#步|回到第#步|跳到第#条|跳到第#步|切换到第#步|播放第#条|播放第#步|播放第#段|step #|go to step #|message #',
    round: '第#轮|第#回合|第#轮讨论|看第#轮|重播第#轮|播放第#轮|跳到第#轮|回到第#轮|第#轮评审|round #|play round #|play the # round',
    speed: '#倍|#倍速|#倍速度|调成#倍速|用#倍播放|播放速度#倍|开#倍速|切换到#倍|#倍速播放|# x|# x speed|play at # x|speed #',
    gemini: 'gemini|只看gemini|只看gemini的回复|筛选gemini|切到gemini|只显示gemini|gemini说了什么|gemini怎么说|看gemini的回答|只看网页端|只看网页回复|show me only gemini|gemini only|show gemini replies|what did gemini say',
    codex: 'codex|只看codex|只看codex的回复|筛选codex|切到codex|只显示codex|codex说了什么|codex怎么说|看codex的回答|只看本地操作|只看本地|show me only codex|codex only|show codex replies|what did codex say',
    all: '全部|全部显示|显示所有|所有消息|显示全部回复|双方都看|两个都看|看完整对话|恢复全部|取消筛选|清除过滤|看所有步骤|显示所有记录|show all|show both|all messages|clear filter',
    read: '朗读|开始读|开始朗读|读|读出来|读给我听|帮我念一下|念一遍|读一下当前内容|朗读当前消息|朗读这条消息|开始读这一条|念出这条回复|读这一段|把这条读出来|把这条读一下|把这段话读出来|语音播报|read|read aloud|read this|read this message|speak',
    stopVoice: '结束对话|关闭连续对话|退出对话|结束语音对话|停止对话|停止朗读|停止语音|退出语音|暂停朗读|停读|安静|闭嘴|关掉朗读|关闭朗读|停止读|静音|关闭声音|把声音关掉|停止说话|停止播报|暂停语音播报|关掉语音|暂停语音|stop reading|mute|stop speaking|silence',
    focus: '专注|专注阅读|专注模式|阅读模式|开启专注阅读|进入阅读模式|收起双星|隐藏动画|隐藏3d|关闭3d|收起星球|只看文字|只看正文|focus|reading mode|hide scene',
    scene: '双星|显示双星|双星界面|返回双星画面|展开双星|打开3d|显示3d场景|恢复3d模式|恢复3d|打开立体视图|回到3d|显示动画|退出专注|退出专注阅读|退出专注模式|退出阅读模式|退出专注阅读模式|关闭专注阅读|关闭阅读模式|显示星球|恢复双星|show scene|show 3d|exit focus|show orbits',
    reset: '复位|重置|视角复位|重置视角|还原视角|恢复默认视角|恢复视角|把视角恢复|回正|镜头归位|重置镜头|恢复初始位置|reset|reset view|reset camera',
    spin: '旋转|旋转双星|继续旋转|转起来|转一圈|旋转起来|开始旋转|自动旋转|让双星转起来|让双星旋转|让星球转动|动起来|开始自转|spin|rotate|start spinning|spin the orbs',
    freeze: '停止旋转|停下旋转|关掉旋转|暂停旋转|暂停转动|关闭动画|关掉自动旋转|停止自动旋转|关闭旋转|关闭自动旋转|停止转动|停止自转|暂停动画|固定视角|静止|定住|冻结画面|freeze|stop rotation|stop spinning|stop rotating',
    zoomIn: '放大|放大一点|拉近|镜头拉近|放大画面|靠近一点|放大星球|放大双星|把双星拉近|近一点|zoom in|closer|move closer',
    zoomOut: '缩小|缩小一点|拉远|镜头拉远|缩小画面|退远一点|缩小星球|缩小双星|把双星拉远|远一点|zoom out|further away|move away',
    review: '评审|交叉评审|进入交叉评审|评审模式|切换到评审示例|设计评审|看评审回放|模型互评|双方互评|battle模式|review|cross review|design review',
    ask: '问答|切换到问答|打开问答模式|进入问答示例|看问答演示|问答回放|提问模式|question mode|q and a|ask mode',
    work: '协作|协作模式|看协作示例|切换到协作|协作回放|进入协作演示|一起工作|work|work mode|collaboration',
    files: '文件往返|文件|文件模式|打开文件往返|看文件传输示例|切换到文件示例|文件传输|文件回放|files|file transfer|file demo',
    help: '帮助|怎么用|玩法|怎么玩|能干什么|能做什么|有哪些指令|支持哪些命令|有哪些语音口令|我能说什么|给我提示|help|commands|what can i say',
    status: '进度|现在在哪|现在到哪一步了|现在第几步|当前步骤|谁在说话|谁在发言|谁在讲|现在是谁|这是谁的回复|轮到谁了|播放到哪了|status|who is speaking|where are we',
    summary: '总结|结论|最后的结论|最终结果|最后结果是什么|最终答案是什么|结论是什么|最后选了什么|最后怎么决定的|最终方案|最终结论是什么|最后的决定|summary|conclusion|what was decided',
    unknown: '今天天气怎么样|播放新闻|播放音乐|播放视频|下载文件|打开网页|打开文件管理器|文件是啥|放大镜|下一个问题是什么|发消息给gemini|问问gemini|让codex写代码|播放下一首歌|我不确定|这是什么|你好|hello|play music|read this document|open file|run code|send to gemini'
  };
  // An explicit veto precedes classification. Never infer multiple operations.
  const veto = /不|别|没|禁止|取消(?!筛选)|或者|和|还是|然后|接着再|同时|(?<!从头)再(?:播|看|读|放|转|切|暂停|跳)|播放暂停|放大缩小|缩小放大|上一步下一步|下一步上一步|并且|并(?:播|切|读|转|朗|停|跳|放|缩)|以及|之后|完了|如果|假如|能否取消|打开网站|发送|上传|转发|发给|下载|删除|执行|命令行|终端|脚本|代码|密码|音乐|歌曲|电影|视频|\b(?:no|not|never|don'?t|do not|or|then|and|send|upload|download|delete|execute|run|music|video|code)\b/i;
  const reject = () => ({action: 'unknown', confidence: 0});
  function normalize(s) {
    return s.normalize('NFKC').trim().toLowerCase().replace(/[’‘]/g, "'")
      .replace(/^(?:你好[,， ]*|麻烦(?:你)?|请问|请(?:你)?|帮我|给我|可以|能不能|能帮我|我想(?:要)?|能否|please\b|could you\b|can you\b|would you\b|\s)+/i, '')
      .replace(/(?:一下子?|一点点|好吗|行吗|谢谢|可以吗|吧|呀|啊|呢|啦|吗|please\b|[。.?!！？，,\s])+$/i, '')
      .replace(/(?:杰米尼|吉米尼|双子座|gemini)/g, ' gemini ').replace(/(?:科德克斯|扣得克斯|codex)/g, ' codex ')
      .replace(/3\s*d\b|三维|三[滴弟迪]/g, '立体').replace(/q\s*(?:&|and)\s*a\b/g,'qa')
      .replace(/\s+/g, ' ').trim();
  }
  function slots(s) {
    const digits = '零一二三四五六七八九';
    const names = {first:1, second:2, third:3, fourth:4, fifth:5};
    const values = [];
    s = s.replace(/(round|step|message) (one|two|three|four|five)\b/g, (_,kind,n) =>
      kind + ' ' + ['','one','two','three','four','five'].indexOf(n))
      .replace(/(?:正常速度|正常倍速|原速|标准速度)/g,'1倍').replace(/半速/g, '0.5倍').replace(/双倍/g,'2倍')
      .replace(/(?:一点五|一倍半)(?:倍速?)?/g,'1.5倍').replace(/零点五|半(?=倍)/g,'0.5')
      .replace(/两(?=[轮条步段倍])/g,'二')
      .replace(/\d+(?:\.\d+)?|[零一二三四五六七八九十]+(?=(?:个步骤|轮|条|段|步|回合|倍))|\b(?:first|second|third|fourth|fifth)(?= (?:round|step|message)\b)/g, (raw, offset, source) => {
        // “下一步”, “最后一条” and “哪一轮” are not numbered commands.
        if (raw === '一' && source[offset - 1] !== '第' && source[offset + 1] !== '倍') return raw;
        const [a,b] = raw.split('十');
        let n = names[raw] ?? Number(raw);
        if (Number.isNaN(n) && /^(?:[一二三四五六七八九]|[一二三四五六七八九]?十[一二三四五六七八九]?)$/.test(raw)) {
          n = b === undefined ? digits.indexOf(raw)
            : (a ? digits.indexOf(a) : 1) * 10 + (b ? digits.indexOf(b) : 0);
        }
        values.push(n);
        return ' # ';
      });
    return {text:s.trim(), values};
  }

  // Sparse, L2-normalized TF-IDF. Han characters and Latin words share a
  // token stream, so "只看 Gemini" and "只看Gemini" have identical features.
  function features(s) {
    const tokens = s.match(/[a-z]+|[\u3400-\u9fff]|#/g) || [];
    const grams = [];
    for (let size = 1; size <= 3; size++) {
      for (let i = 0; i + size <= tokens.length; i++) grams.push(tokens.slice(i, i + size).join(' '));
    }
    return new Set(grams);
  }
  function train() {
    const rows = [], df = new Map();
    for (const [action, phrases] of Object.entries(corpus)) {
      for (const phrase of phrases.split('|')) {
        const grams = features(normalize(phrase));
        if (!grams.size) continue;
        rows.push({action, grams});
        for (const g of grams) df.set(g, (df.get(g) || 0) + 1);
      }
    }
    const idf = g => 1 + Math.log((rows.length + 1) / (1 + (df.get(g) || 0)));
    function vector(grams) {
      const weights = new Map();
      let norm = 0;
      for (const g of grams) {
        const w = df.has(g) ? idf(g) : 3.5;
        weights.set(g, w);
        norm += w*w;
      }
      for (const [g,w] of weights) weights.set(g, w / Math.sqrt(norm));
      return weights;
    }
    const examples = rows.map(({action, grams}) => ({action, weights:vector(grams)}));
    return s => {
      const grams = features(s);
      const terms = [...grams].filter(g => !g.includes(' '));
      if (terms.filter(t => df.has(t)).length < terms.length * .66) return reject();
      const query = vector(grams);
      const scores = new Map();
      for (const {action, weights} of examples) {
        let cosine = 0;
        for (const [key, weight] of weights) cosine += weight * (query.get(key) || 0);
        if (cosine > (scores.get(action) || 0)) scores.set(action, cosine);
      }
      const [[action,score=0]=[], [,other=0]=[]] = [...scores].sort((a,b) => b[1]-a[1]);
      if (action === 'unknown' || score < .51 || score - other < .09) return reject();
      return {action, confidence: Math.min(1, Math.round(score*1000) / 1000)};
    };
  }

  let classify;
  return input => {
    if (typeof input !== 'string' || input.length > 100) return reject();
    const s = normalize(input);
    if (!s || s.length > 48 || veto.test(s) || /[^a-z0-9.\u3400-\u9fff\s]|\.(?!\d)/.test(s)) return reject();
    const {text, values} = slots(s);
    if (/^\.|[^0-9]\./.test(s) || values.length > 1 || (/gemini/.test(s) && /codex/.test(s))) return reject();
    if (!classify) classify = train();
    const result = classify(text);
    const value = values[0];
    if (/关掉|关闭|停止|退出|取消|暂停/.test(s) && !['stopVoice','freeze','scene','focus','pause','all'].includes(result.action)) return reject();
    if (result.action === 'speed') {
      if (![.5,1,1.5,2].includes(value) || !/倍|\bx\b|speed/.test(text)) return reject();
    } else if (result.action === 'step' || result.action === 'round') {
      if (!Number.isSafeInteger(value) || value < 1 || !/(步|轮|条|段|回合|step|message|round)/.test(text)) return reject();
    } else if (values.length) return reject();
    return values.length ? {...result, value} : result;
  };
})();
