// The theater follows the same selected step as the reading view. All playback
// controls are local, including when following a live file from either host.
function createCinema() {
  const $ = (id) => document.getElementById(id);
  const root = $("cinema"),
    space = $("cosmos"),
    ruler = $("film-ruler"),
    play = $("film-play"),
    core = $("nucleus"),
    tip = $("film-tip"),
    exportBox = $("film-export"),
    soundtrack = $("soundtrack");
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const two = (x) => String(x).padStart(2, "0");
  const active = (button, value) => button.setAttribute("aria-pressed", String(value));
  const cams = root.querySelectorAll("[data-shot]");
  let renderer,
    score,
    raf,
    sceneTime = 0,
    last = 0,
    lastCut = -100,
    blastAt = -100,
    shot = 0,
    tilt = 0,
    yaw = 0,
    zoom = 1,
    dragX = 0,
    dragY = 0,
    lens = 1,
    holding = null,
    drag = null,
    session = 0,
    startStep,
    level = 0,
    shake = 0,
    noticeTimer,
    quality = 1,
    slow = 0;
  let reel,
    videoUrl,
    ownFullscreen = false;
  function notify(text) {
    const out = $("film-notice");
    out.textContent = text;
    out.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (out.hidden = true), 2950);
  }
  function build(width, height, software = false) {
    let canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    let backend;
    if (!software) {
      try {
        backend = createHorizonGL(canvas);
      } catch {
        canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
      }
    }
    const kind = backend ? "webgl" : "2d";
    backend ||= createHorizon2D(canvas);
    return { canvas, kind, ...backend };
  }
  function mount(soft = false) {
    renderer?.dispose();
    renderer = build(32, 32, soft);
    const target = renderer.canvas;
    target.setAttribute("aria-hidden", "true");
    target.addEventListener(
      "webglcontextlost",
      () => {
        if (root.open && renderer?.canvas === target) {
          mount(true);
          resize();
        }
      },
      { once: true },
    );
    root.dataset.renderer = renderer.kind;
    space.replaceChildren(target);
    resize();
  }
  function resize() {
    if (!root.open || !renderer) return;
    const w = space.clientWidth,
      h = space.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(2, devicePixelRatio || 1, Math.sqrt(3150000 / w / h)) * quality;
    renderer.canvas.width = Math.round(w * ratio);
    renderer.canvas.height = Math.round(h * ratio);
    paint(0);
  }
  function cue() {
    score?.cue({
      index: currentStep,
      web: visibleFlow()[currentStep].site === web,
      final: currentStep === visibleFlow().length - 1,
    });
  }
  function sync() {
    if (!root.open) return;
    const list = visibleFlow(),
      step = list[currentStep];
    if (!step) return;
    const remote = step.site === web;
    root.style.setProperty("--accent", remote ? "#d8adff" : "#83fff5");
    $("cine-local").setAttribute("aria-current", String(!remote));
    $("cine-web").setAttribute("aria-current", String(remote));
    $("cine-local").disabled = !list.some((s) => s.site === local);
    $("cine-web").disabled = !list.some((s) => s.site === web);
    $("film-title").textContent = step.heading || step.title;
    $("film-line").textContent = currentText().slice(0, 450);
    $("film-who").textContent = remote ? "Gemini" : hostName;
    $("film-kind").textContent = currentMode === "review" ? step.title : step.edge || step.site;
    $("film-prev").disabled = currentStep === 0;
    $("film-next").disabled = currentStep === list.length - 1;
    $("film-count").textContent = two(currentStep + 1) + " / " + two(list.length);
    play.disabled = list.length < 2;
    const running = playbackTimer !== null;
    active(play, running);
    play.setAttribute("aria-label", running ? "暂停" : "播放");
    play.querySelector("path").setAttribute("d", running ? "M5 3h5v18H5zM14 3h5v18h-5z" : "M6 3 21 12 6 21z");
    if (ruler.childElementCount !== list.length) {
      ruler.replaceChildren();
      list.forEach((s, i) => {
        const button = document.createElement("button"),
          label = document.createElement("span");
        button.title = two(i + 1) + " · " + s.title;
        label.textContent = button.title;
        button.append(document.createElement("i"), label);
        button.onclick = () => jump(i);
        ruler.append(button);
      });
    }
    for (const [i, b] of Array.from(ruler.children).entries()) {
      b.classList.toggle("past", i < currentStep);
      b.setAttribute("aria-current", String(i === currentStep));
    }
    const current = ruler.children[currentStep];
    if (
      current.offsetLeft < ruler.offsetLeft ||
      current.offsetLeft + current.offsetWidth > ruler.offsetLeft + ruler.clientWidth ||
      ruler.scrollLeft > 0
    )
      ruler.scrollLeft =
        current.offsetLeft - ruler.offsetLeft - (ruler.clientWidth - current.offsetWidth) / 2;
    if (startStep !== step) {
      startStep = step;
      lastCut = sceneTime;
      cue();
      if (!motion.matches)
        $("film-title").animate?.(
          [
            { opacity: 0.4, transform: "translateY(8px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 510, easing: "ease-out" },
        );
      if (motion.matches) paint(0);
    }
  }
  function camera(time, index, mode) {
    if (mode === 1) return [-0.71, -0.61 + 0.21 * Math.sin(time * 0.27), 1.32];
    if (mode === 2) return [0.94, 0.79 + Math.sin(time * 0.22) * 0.19, 0.85];
    return [
      [0.02, -0.06, 1.02],
      [-0.35, -0.63, 1.11],
      [0.27, 0.23, 0.92],
      [0.53, -0.7, 0.93],
      [-0.06, 0.02, 0.98],
    ][index % 5];
  }
  function paint(dt) {
    if (!renderer || !root.open || !renderer.canvas.width) return;
    const reduced = motion.matches;
    const step = visibleFlow()[currentStep];
    const progress = sceneTime - lastCut;
    level = holding === null ? 0 : clamp((performance.now() - holding) / 1150, 0, 1);
    if (holding !== null) {
      core.style.setProperty("--hold", level);
      score?.charge(level);
    }
    const t = reduced ? 0 : sceneTime;
    const blast = reduced ? 0 : shake * clamp(1 - (sceneTime - blastAt) / 1.35, 0, 1);
    const [a, b, c] = camera(t, currentStep, shot);
    const k = dt === 0 || reduced ? 1 : 1 - Math.exp(-dt * 3.3);
    tilt = mix(tilt, clamp(a + dragY, -1, 1), k);
    yaw = mix(yaw, clamp(b + dragX + Math.sin(t * 0.17) * 0.085, -1, 1), k);
    zoom = mix(zoom, clamp((c + 0.025 * Math.sin(t * 0.33)) * lens + 0.19 * level, 0.66, 1.58), k);
    renderer.draw({
      time: t,
      tilt,
      yaw,
      zoom: zoom * (1 - 0.18 * blast),
      side: step.site === web ? 1 : -1,
      charge: level,
      blast,
      transfer: !reduced && step.edge && progress < 2.8 ? progress / 2.8 : -1,
      reduced,
    });
  }
  function loop(now) {
    raf = 0;
    if (!root.open || document.hidden || exportBox.open) return;
    if (!last || now - last >= (renderer?.kind === "2d" ? 38 : 26)) {
      const dt = last ? Math.min(0.14, (now - last) / 1000) : 0;
      if (last && now - last > 85 && quality > 0.61) slow++;
      else slow = Math.max(0, slow - 1);
      if (slow > 8) {
        quality = Math.max(0.6, quality * 0.82);
        resize();
        slow = 0;
      }
      last = now;
      sceneTime += dt;
      paint(dt);
    }
    if (!motion.matches || holding !== null) raf = requestAnimationFrame(loop);
  }
  function wake() {
    cancelAnimationFrame(raf);
    last = 0;
    if (root.open) raf = requestAnimationFrame(loop);
  }
  function setShot(i) {
    shot = i;
    dragX = dragY = 0;
    lens = 1;
    cams.forEach((b, n) => active(b, n === shot));
    if (motion.matches) paint(0);
  }
  cams.forEach((b, i) => (b.onclick = () => setShot(i)));
  function start() {
    if (root.open) return;
    endConversation();
    stopPlayback();
    score = createDuelScore();
    session++;
    root.showModal();
    root.classList.remove("clean");
    active($("film-clean"), false);
    space.tabIndex = -1;
    $("cine-local").querySelector("span").textContent = hostName;
    if (hostName === "Antigravity")
      $("cine-local").querySelector("path").setAttribute("d", "M4 25Q11 24 14 12Q17 3 20 12Q24 25 29 25");
    $("make-reel").hidden = !!evidence || currentMode !== "review";
    $("screen").hidden = !document.fullscreenEnabled;
    tip.style.opacity = 1;
    startStep = null;
    quality = 1;
    slow = 0;
    sceneTime = 0;
    blastAt = -100;
    setShot(0);
    sync();
    mount();
    wake();
  }
  function close() {
    if (!root.open) return;
    if (exportBox.open) exportBox.close();
    if (ownFullscreen && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    ownFullscreen = false;
    root.close();
    stopPlayback();
    session++;
    cancelAnimationFrame(raf);
    drag = null;
    holding = null;
    level = 0;
    core.classList.remove("charging");
    core.style.setProperty("--hold", 0);
    score?.dispose();
    score = null;
    active(soundtrack, false);
    renderer?.dispose();
    renderer = null;
    space.replaceChildren();
    ruler.replaceChildren();
    root.classList.remove("clean");
    $("film-notice").hidden = true;
    updateScene();
  }
  const clean = () => {
    active($("film-clean"), root.classList.toggle("clean"));
    $("film-clean").focus({ preventScroll: true });
  };
  $("film-clean").onclick = clean;
  $("launch-film").onclick = start;
  $("leave").onclick = close;
  $("film-more").onclick = () => {
    close();
    stage.focus({ preventScroll: true });
  };
  root.addEventListener("cancel", (e) => {
    e.preventDefault();
    if (root.classList.contains("clean")) clean();
    else close();
  });
  $("film-prev").onclick = () => moveStep(-1);
  $("film-next").onclick = () => moveStep(1);
  play.onclick = () => {
    playButton.click();
    sync();
  };
  function seekSpeaker(site) {
    const list = visibleFlow();
    for (let k = 1; k <= list.length; k++) {
      const index = (currentStep + k) % list.length;
      if (list[index].site === site) {
        jump(index);
        return;
      }
    }
  }
  $("cine-local").onclick = () => seekSpeaker(local);
  $("cine-web").onclick = () => seekSpeaker(web);
  $("screen").onclick = async () => {
    try {
      // A modal dialog cannot itself become a fullscreen element.
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        ownFullscreen = true;
      } else {
        await document.exitFullscreen();
        ownFullscreen = false;
      }
    } catch {
      notify("这个窗口暂时无法进入全屏");
    }
  };
  soundtrack.onclick = async () => {
    const id = session;
    if (soundtrack.getAttribute("aria-pressed") === "true") {
      active(soundtrack, false);
      score.disable();
      return;
    }
    const ok = await score.enable();
    if (id !== session) return;
    active(soundtrack, ok);
    if (ok) cue();
    else notify("当前浏览器无法播放配乐");
  };
  function begin() {
    if (holding !== null) return;
    holding = performance.now();
    core.classList.add("charging");
    stopPlayback();
    tip.style.opacity = 0;
    wake();
  }
  function release(fire) {
    if (holding === null) return;
    shake = clamp((performance.now() - holding) / 1150, 0.32, 1);
    holding = null;
    core.classList.remove("charging");
    core.style.setProperty("--hold", 0);
    score?.charge(0);
    if (fire) {
      blastAt = sceneTime;
      score?.burst(shake);
      jump((currentStep + 1) % visibleFlow().length);
    }
    wake();
  }
  core.onpointerdown = (e) => {
    if (e.button === 0 && e.isPrimary) {
      core.setPointerCapture(e.pointerId);
      begin();
    }
  };
  core.onpointerup = (e) => {
    if (e.isPrimary) release(true);
  };
  core.onpointercancel = core.onlostpointercapture = () => release(false);
  core.oncontextmenu = (e) => e.preventDefault();
  core.onclick = (e) => {
    if (e.detail === 0) {
      begin();
      release(true);
    }
  };
  space.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    space.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, u: dragX, v: dragY };
    tip.style.opacity = 0;
  };
  space.onpointermove = (e) => {
    if (!drag || !e.isPrimary) return;
    dragX = clamp(drag.u + ((e.clientX - drag.x) / space.clientWidth) * 2.6, -1.8, 1.8);
    dragY = clamp(drag.v + ((drag.y - e.clientY) / space.clientHeight) * 3.2, -1.9, 1.9);
    if (motion.matches) paint(0);
  };
  space.onlostpointercapture = () => (drag = null);
  space.ondblclick = () => setShot(0);
  root.addEventListener(
    "wheel",
    (event) => {
      if (exportBox.open || event.ctrlKey || ruler.contains(event.target)) return;
      event.preventDefault();
      lens = clamp(lens * Math.exp(-0.001 * event.deltaY), 0.59, 1.85);
      if (motion.matches) paint(0);
    },
    { passive: false },
  );
  root.addEventListener("keydown", (e) => {
    if (e.isComposing || e.metaKey || e.altKey || e.ctrlKey || exportBox.open) return;
    if (e.key === "ArrowLeft" && currentStep > 0) moveStep(-1);
    else if (e.key === "ArrowRight" && currentStep + 1 < visibleFlow().length) moveStep(1);
    else if (e.key === " " && !e.repeat) play.click();
    else if (e.key.toLowerCase() === "h") clean();
    else if (["1", "2", "3"].includes(e.key)) setShot(Number(e.key) - 1);
    else return;
    e.preventDefault();
  });
  document.addEventListener("visibilitychange", () => {
    if (!root.open) return;
    if (document.hidden) {
      release(false);
      stopPlayback();
      cancelAnimationFrame(raf);
    } else wake();
  });
  window.addEventListener("pagehide", close);
  new ResizeObserver(resize).observe(space);
  motion.addEventListener("change", wake);
  const video = exportBox.querySelector("video"),
    render = $("render-reel"),
    save = $("save-reel"),
    bar = $("reel-progress"),
    status = $("reel-status");
  $("make-reel").onclick = () => {
    if (evidence || currentMode !== "review") return;
    stopPlayback();
    cancelAnimationFrame(raf);
    status.textContent = "";
    render.hidden = false;
    save.hidden = bar.hidden = video.hidden = true;
    exportBox.showModal();
  };
  $("reel-x").onclick = () => exportBox.close();
  exportBox.onclose = () => {
    reel?.cancel();
    reel = null;
    video.pause();
    video.removeAttribute("src");
    video.load();
    save.removeAttribute("href");
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    videoUrl = null;
    wake();
  };
  render.onclick = async () => {
    if (evidence || currentMode !== "review" || !exportBox.open || reel) return;
    render.hidden = true;
    bar.hidden = false;
    bar.value = 0;
    status.textContent = "正在本机渲染，请保持此页可见";
    const film = build(720, 850);
    const job = createDuelReel({
      canvas: film.canvas,
      onProgress: (v) => (bar.value = v),
      onFrame: ({ index, phase, time }) => {
        const now = camera(time, index, 0),
          prev = camera(time, Math.max(0, index - 1), 0);
        const k = 1 - Math.pow(1 - clamp(phase * 2, 0, 1), 3);
        const tilt = mix(prev[0], now[0], k),
          yaw = mix(prev[1], now[1], k);
        film.draw({
          time,
          tilt,
          yaw,
          zoom: mix(prev[2], now[2], k) * 1.16 + 0.08 * phase,
          side: index % 2 ? 1 : -1,
          charge: 0,
          blast: index > 0 ? 0.45 * (1 - k) : 0,
          transfer: phase,
          reduced: false,
        });
      },
    });
    reel = job;
    try {
      const blob = await job.record();
      if (reel !== job || !exportBox.open) return;
      videoUrl = URL.createObjectURL(blob);
      video.src = save.href = videoUrl;
      const ext = blob.type.startsWith("video/mp4") ? "mp4" : "webm";
      save.download = "ask-chatgemini-duel." + ext;
      save.hidden = video.hidden = false;
      bar.hidden = true;
      status.textContent =
        "720 × 1280　·　" + ext.toUpperCase() + "　·　" + (blob.size / 1048576).toFixed(1) + " MB";
    } catch (error) {
      if (reel !== job) return;
      status.textContent = error.name === "AbortError" ? "已取消，可重新生成" : "此浏览器暂时无法导出视频";
      render.hidden = false;
      bar.hidden = true;
    } finally {
      if (reel === job) reel = null;
      film.dispose();
    }
  };
  return { start, sync, close, root };
}
