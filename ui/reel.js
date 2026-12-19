// One anonymous, silent vertical film. The caller draws only the demo animation
// into a dedicated canvas. No screen capture, recordings, DOM text or assets.
function createDuelReel({ canvas, onFrame, onProgress = () => {} }) {
  const formats = [
    "video/mp4;codecs=avc1.42E01F",
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ].filter((type) => {
    try {
      return typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type);
    } catch {
      return false;
    }
  });
  const supported =
    formats.length > 0 &&
    typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function";
  const W = 720,
    H = 1280,
    sceneH = 850;
  const colors = ["#78f9f1", "#d4a7ff", "#78f9f1", "#d4a7ff", "#ffcf87"];
  const shots = [
    ["Codex", "发起评审", "哪条绿边更显眼？", "找空闲 GPU，你会选 A 还是 B？"],
    ["Gemini", "第一轮", "把整条左边点亮", "沿着左侧扫一眼，就能找到空闲卡。"],
    ["Codex", "反例", "四五张卡同时亮呢？", "满屏绿线，可能抢了选中框的风头。"],
    ["Gemini", "第二轮", "短边更克制，但有个坑", "卡片一高，两格绿边可能被彩条淹没。"],
    ["Codex", "最终方案", "只亮两格，提亮卡号", "两秒内能找到吗？还没做计时测试。"],
  ];
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const face = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif';
  const mono = "ui-monospace,SFMono-Regular,Menlo,monospace";

  function paint(c, index, phase) {
    const accent = colors[index],
      [speaker, section, headline, note] = shots[index];
    const text = (s, x, y, size, weight, color, width, family = face) => {
      c.font = weight + " " + size + "px " + family;
      c.fillStyle = color;
      c.fillText(s, x, y, width);
    };
    const rect = (x, y, w, h, color) => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    };
    const shade = (y, bottom, from, to) => {
      const gradient = c.createLinearGradient(0, y, 0, bottom);
      gradient.addColorStop(0, from);
      gradient.addColorStop(1, to);
      rect(0, y, W, bottom - y, gradient);
    };
    rect(0, 0, W, H, "#060917");
    const scale = Math.max(W / canvas.width, sceneH / canvas.height);
    const w = canvas.width * scale,
      h = canvas.height * scale;
    c.save();
    c.beginPath();
    c.rect(0, 0, W, sceneH);
    c.clip();
    c.drawImage(canvas, (W - w) / 2, (sceneH - h) / 2, w, h);
    c.restore();
    shade(0, 182, "#050716eb", "#05071600");
    shade(645, sceneH, "#06091700", "#060917");
    const glow = c.createRadialGradient(100, 966, 1, 100, 966, 475);
    glow.addColorStop(0, accent + "15");
    glow.addColorStop(1, accent + "00");
    rect(0, 530, W, 750, glow);

    // Linked orbits, repeated at a fixed position across all five cuts.
    for (const sign of [1, -1]) {
      c.beginPath();
      c.ellipse(72, 92, 25, 12, (sign * Math.PI) / 4, 0, Math.PI * 2);
      c.strokeStyle = sign > 0 ? colors[0] : colors[1];
      c.lineWidth = 4.3;
      c.stroke();
    }
    text("Ask Chat Gemini", 111, 102, 28, 680, "#f1f5ff", 320);
    text("v0.5", 573, 100, 21, 500, "#c0c7e4", 80, mono);

    // Hold the opening and closing frames for thumbnails. Intermediate cuts
    // move the caption as a unit rather than making viewers wait for typing.
    const enter = index ? clamp(phase * 16) : 1;
    const leave = index === shots.length - 1 ? 1 : clamp((1 - phase) * 22);
    c.save();
    c.globalAlpha = Math.min(enter, leave);
    c.translate(0, 24 * (1 - enter) ** 2 - 10 * (1 - leave));
    rect(55, 787, 34, 3, accent);
    text(speaker + "   /   " + section, 104, 796, 25, 650, accent, 384);
    text("0" + (index + 1) + " / 05", 536, 795, 21, 550, "#c4cbe6", 120, mono);
    text(headline, 52, 879, 49, 760, "#f6f8ff", 584);
    text(note, 54, 940, 29, 480, "#d4dbf1", 580);

    // Draw the two anonymous design alternatives with the same example data.
    // A fixed layout lets the viewer compare the length of the marker at a glance.
    for (let i = 0; i < 2; i++) {
      const x = 54 + i * 298,
        y = 990;
      const selected = index === 1 ? !i : index >= 3 && i;
      c.beginPath();
      if (c.roundRect) c.roundRect(x, y, 280, 94, 16);
      else c.rect(x, y, 280, 94);
      c.fillStyle = selected ? "#162538" : "#0e1424";
      c.fill();
      c.lineWidth = selected ? 2.5 : 1.5;
      c.strokeStyle = selected ? accent : "#384259";
      c.stroke();
      rect(x + 15, y + 13, 6, i ? 33 : 68, "#68f2ae");
      text("GPU 01", x + 34, y + 40, 22, 700, "#89f8c0", 95, mono);
      text(i ? "B  两格" : "A  通高", x + 164, y + 39, 21, 600, selected ? accent : "#ced4e7", 105);
      for (let k = 0; k < 19; k++) rect(x + 34 + 12 * k, y + 61, 9, 9, k ? "#394762" : "#72dde3");
    }
    c.restore();
    for (let i = 0; i < 5; i++) {
      rect(54 + 118 * i, 1131, 108, 3, "#2a3349");
      rect(54 + 118 * i, 1131, 108 * (i < index ? 1 : i === index ? phase : 0), 3, colors[i]);
    }
    text("匿名评审复盘   ·   数据为示意", 54, 1177, 20, 480, "#929fbf", 548);
  }

  let active = null;
  const abort = () => new DOMException("短片录制已取消", "AbortError");
  function cancel() {
    active?.(abort());
  }

  async function record() {
    if (!supported) throw Error("此浏览器不支持本地短片录制，请使用支持画布录制的浏览器。");
    if (active) throw Error("正在录制，请先结束当前短片。");
    if (document.hidden) throw abort();
    if (!canvas?.width || !canvas.height || typeof onFrame !== "function") throw Error("缺少演示画布。");
    return new Promise((resolve, reject) => {
      const output = document.createElement("canvas");
      output.width = W;
      output.height = H;
      const ctx = output.getContext("2d", { alpha: false });
      const chunks = [];
      let recorder,
        stream,
        timer,
        animation,
        start,
        prev = -1,
        ending = false;
      const visibility = () => {
        if (document.hidden) cancel();
      };
      function finish(error, blob) {
        if (active !== finish) return;
        active = null;
        clearTimeout(timer);
        cancelAnimationFrame(animation);
        document.removeEventListener("visibilitychange", visibility);
        window.removeEventListener("pagehide", cancel);
        if (recorder) {
          recorder.ondataavailable = recorder.onerror = recorder.onstop = null;
          try {
            if (recorder.state !== "inactive") recorder.stop();
          } catch {}
        }
        for (const track of stream?.getTracks() || []) track.stop();
        output.width = output.height = 0;
        chunks.length = 0;
        if (error) reject(error);
        else resolve(blob);
      }
      active = finish;
      const fps = navigator.hardwareConcurrency <= 4 ? 18 : 24;
      const duration = 16.5;
      // Real elapsed time determines each cut. Slow devices simply skip frames.
      function tick(now) {
        if (active !== finish) return;
        if (document.hidden) return cancel();
        try {
          const seconds = Math.min(duration, Math.max(0, (now - start) / 1000));
          const frame = Math.floor(seconds * fps);
          if (frame !== prev) {
            const step = (seconds * shots.length) / duration;
            const index = Math.min(shots.length - 1, Math.floor(step));
            const phase = step - index;
            onFrame({ index, phase, time: seconds });
            if (active !== finish) return;
            paint(ctx, index, phase);
            onProgress(seconds / duration);
            prev = frame;
          }
          if (active !== finish) return;
          if (now - start >= duration * 1000 + 180) {
            ending = true;
            recorder.stop();
          } else animation = requestAnimationFrame(tick);
        } catch (error) {
          finish(error);
        }
      }
      try {
        if (!ctx) throw Error("浏览器无法创建短片画布。");
        stream = output.captureStream(fps);
        for (const mimeType of formats) {
          try {
            recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5600000 });
            break;
          } catch {}
        }
        if (!recorder) throw Error("无法启动本机视频编码器。");
        recorder.onerror = (e) => finish(e.error || Error("视频编码失败。"));
        recorder.ondataavailable = (e) => {
          if (e.data?.size) chunks.push(e.data);
        };
        recorder.onstop = () => {
          if (!ending || !chunks.length) return finish(Error("录制中断，请保持页面可见后重试。"));
          finish(null, new Blob(chunks, { type: recorder.mimeType || chunks[0].type }));
        };
        document.addEventListener("visibilitychange", visibility);
        window.addEventListener("pagehide", cancel);
        timer = setTimeout(() => finish(Error("视频编码超时，请重试。")), 30000);
        recorder.start();
        start = performance.now();
        tick(start);
      } catch (error) {
        finish(error);
      }
    });
  }
  return { supported, record, cancel };
}
