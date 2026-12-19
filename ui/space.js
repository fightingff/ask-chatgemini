// A software 3D renderer. Project both hemispheres and orbit planes separately
// so the foreground rings and marks pass in front of an opaque planet.
function createSignalScene() {
  const canvas = document.getElementById("signal-canvas");
  // Reuse the complete projected scene while animating a voice signal or a
  // packet. With a fixed camera those overlays cost only a blit and a few arcs.
  const output = canvas.getContext("2d");
  const sky = document.createElement("canvas");
  let ctx = sky.getContext("2d");
  const spin = document.getElementById("spin");
  const reset = document.getElementById("home-view");
  const tau = Math.PI * 2;
  const { sin, cos, sqrt, min, max } = Math;
  const palette = [
    ["#0645bc", "#00baff", "#42fff6", "#c5fffc"],
    ["#511ebe", "#973aff", "#f28cff", "#ffe3ff"],
  ];
  let w,
    h,
    r,
    cy,
    dpr,
    frame,
    inView = true,
    last = 0,
    lastProjection = 0;
  let dirty = true,
    wave;
  const field = ctx;
  let yaw = 0,
    pitch = 0,
    zoom = 1,
    clock = 0;
  let rotating = !motion.matches;
  const pointers = new Map();
  let seed = 4278;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const stars = Array.from({ length: 490 }, () => [random(), random(), random()]);
  const dust = Array.from({ length: 1100 }, () => [random() * tau, random() ** 2, random(), random()]);
  const skyColor = ["#81a6ff", "#98d7ff", "#e0ceff", "#edfeff"];
  const clamp = (x, a, b) => min(b, max(a, x));
  if (!ctx || !output) {
    spin.disabled = reset.disabled = true;
    return Object.assign(() => {}, { act: () => false });
  }

  // Both planets use the same unit circles and Fibonacci sphere.
  const circle = (n) => Array.from({ length: n + 1 }, (_, i) => [cos((tau * i) / n), sin((tau * i) / n)]);
  const orbits = circle(116),
    latitudes = circle(100);
  let lattice = [];
  function buildLattice(points) {
    if (lattice.length === points) return;
    lattice = Array.from({ length: points }, (_, i) => {
      const y = 1 - (2 * i) / points,
        a = i * 2.39996323,
        d = sqrt(1 - y * y);
      return [d * cos(a), y, d * sin(a)];
    });
  }
  function dot(x, y, size, color, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x - size / 2, y - size / 2, size, size);
  }
  function glow(x, y, r, color, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(0.32, color + "70");
    g.addColorStop(1, color + "00");
    ctx.globalAlpha = a;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function disc(x, y, r, color, a = 1) {
    ctx.globalAlpha = a;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }

  function planet(side, active) {
    const p = palette[side],
      sign = side ? -1 : 1;
    const radius = r * zoom * (active ? 1.035 : 0.965);
    const cx = side ? (w * 5) / 6 : w / 6;
    const angle = yaw + clock * 0.17 * sign;
    const tilt = 0.23 + pitch;
    const ca = cos(angle),
      sa = sin(angle),
      ct = cos(tilt),
      st = sin(tilt);
    const bank = sign * -0.46 + 0.09 * sin(clock * 0.23) + yaw * 0.16;
    const cb = cos(bank),
      sb = sin(bank);
    // Cartesian rotation + perspective. The camera is six radii from the center.
    function project(x, y, z) {
      const u = x * ca + z * sa,
        v = z * ca - x * sa;
      const b = y * ct - v * st,
        depth = v * ct + y * st;
      const scale = (radius * 6) / (6 - depth);
      return [(u * cb - b * sb) * scale, (u * sb + b * cb) * scale, depth];
    }
    ctx.save();
    ctx.translate(cx, cy);
    const sender = active && !!deck.dataset.stream;
    glow(0, 0, radius * 2.26, p[0], sender ? 0.94 : 0.4);
    glow(0, 0, radius * 1.62, p[1], sender ? 0.72 : 0.44);
    if (sender) {
      const rim = ctx.createRadialGradient(0, 0, radius, 0, 0, radius * 1.44);
      rim.addColorStop(0, p[2] + "b0");
      rim.addColorStop(0.26, p[1] + "48");
      rim.addColorStop(1, p[0] + "00");
      disc(0, 0, radius * 1.44, rim);
    }
    const front = [],
      back = [];
    const moons = [];
    for (let j = 0; j < 22; j++) {
      const plane = j < 13 ? 0.09 + 0.012 * j : j < 19 ? -0.55 + 0.018 * (j - 13) : 1.1 + 0.01 * j;
      const inclination = plane + 0.1 * sin(clock * 0.43 + j * 0.16);
      const co = cos(inclination),
        si = sin(inclination);
      const distance = j < 13 ? 1.18 + j * 0.041 : j < 19 ? 1.26 + 0.083 * (j - 13) : 1.29 + 0.03 * (j - 19);
      const near = new Path2D(),
        far = new Path2D();
      let prev;
      for (let i = 0; i <= 116; i++) {
        const [x, y] = orbits[i];
        const pt = project(x * distance, y * si * distance, y * co * distance);
        if (prev) {
          const part = pt[2] > 0 ? near : far;
          if (prev[2] > 0 !== pt[2] > 0 || i === 1) part.moveTo(prev[0], prev[1]);
          part.lineTo(pt[0], pt[1]);
        }
        prev = pt;
      }
      const bright = j === 2 || j === 9 || j === 16;
      const line = [p[1 + (j % 2)], bright ? 0.91 : 0.27, bright ? 1.14 : 0.58];
      front.push([near, ...line]);
      back.push([far, ...line]);
      if (bright || j % 4 === 0) {
        const a = j * 2.4 + side * 1.75 + clock * (0.24 + j * 0.013) * sign;
        moons.push([...project(cos(a) * distance, sin(a) * si * distance, sin(a) * co * distance), bright]);
      }
    }
    function rings(lines, near) {
      ctx.globalCompositeOperation = "lighter";
      for (const [path, color, a, size] of lines) {
        ctx.globalAlpha = a * (near ? 0.84 : 0.47);
        ctx.lineWidth = size;
        ctx.strokeStyle = color;
        ctx.stroke(path);
      }
      for (const [x, y, z, bright] of moons) {
        if (z > 0 !== near) continue;
        const size = max(1, radius * (bright ? 0.033 : 0.018));
        glow(x, y, size * 5, p[1], 0.9);
        disc(x, y, size, p[3]);
      }
      ctx.globalCompositeOperation = "source-over";
    }
    rings(back, false);
    for (const [a, k, f, b] of dust) {
      const d = 1.01 + k * 0.88,
        t = a + clock * (0.07 + 0.07 * f);
      const [x, y] = project(d * cos(t), d * sin(t), 0.68 * (f - 0.5));
      dot(x, y, 0.55 + 1.18 * b, p[1 + (f > 0.6 ? 1 : 0)], (0.22 + 0.77 * b) * (1 - k));
    }
    const surface = ctx.createRadialGradient(
      -0.16 * radius,
      -0.21 * radius,
      0.04 * radius,
      0,
      0,
      radius * 1.014,
    );
    surface.addColorStop(0, side ? "#32165a" : "#042e4c");
    surface.addColorStop(0.5, side ? "#170c38" : "#061636");
    surface.addColorStop(0.82, side ? "#311059" : "#063368");
    surface.addColorStop(0.945, p[0]);
    surface.addColorStop(0.994, p[2]);
    surface.addColorStop(1, p[3]);
    disc(0, 0, radius * 1.014, surface);
    ctx.globalCompositeOperation = "lighter";
    // A Fibonacci lattice with a moving density wave on the sphere surface.
    for (let i = 0; i < lattice.length; i++) {
      const [x, ly, z] = lattice[i];
      const [u, v, depth] = project(x, ly, z);
      if (depth < 0.165) continue;
      const intensity = 0.5 + 0.5 * cos(8 * ly + sin(4 * x + clock * 0.35) * 2 + z * 4);
      const lum = (0.14 + 0.86 * intensity ** 3) * (1.25 - depth);
      dot(u, v, 0.74 + intensity * 0.96, p[i % 7 === 0 ? 3 : 2], lum);
    }
    for (let j = 0; j < 30; j++) {
      const path = new Path2D();
      let open = false;
      for (let i = 0; i <= 100; i++) {
        const a = (tau * i) / 100;
        const lat = 0.85 * sin(j * 0.21) + 0.13 * sin(a * 3 + j * 0.28 + 0.32 * clock);
        const [ca, sa] = latitudes[i],
          cl = cos(lat);
        const [x, y, z] = project(ca * cl, sin(lat), sa * cl);
        if (z < 0.165) {
          open = false;
          continue;
        }
        if (!open) path.moveTo(x, y);
        else path.lineTo(x, y);
        open = true;
      }
      ctx.globalAlpha = j % 5 ? 0.18 : 0.45;
      ctx.strokeStyle = p[1 + (j % 2)];
      ctx.lineWidth = j % 5 ? 0.5 : 0.88;
      ctx.stroke(path);
    }
    ctx.globalCompositeOperation = "source-over";
    rings(front, true);
    glow(0, 0, radius * 0.87, "#04051a", 0.96);
    glow(0, 0, radius * 0.59, "#06051a", 0.94);
    // Orbital sunrise follows camera angle.
    const sun = sign * 0.62 - 0.21 * yaw;
    const sx = sin(sun) * radius,
      sy = -cos(sun) * radius;
    ctx.globalCompositeOperation = "lighter";
    glow(sx, sy, 0.55 * radius, p[1], 0.81);
    ctx.translate(sx, sy);
    ctx.rotate(sun);
    ctx.scale(1, 0.11);
    glow(0, 0, 0.68 * radius, p[2], 0.95);
    glow(0, 0, 0.24 * radius, p[3], 1);
    ctx.restore();
  }

  function bridge() {
    const grad = ctx.createLinearGradient(w / 6, 0, (w * 5) / 6, 0);
    grad.addColorStop(0, "#76fff6");
    grad.addColorStop(0.25, "#20d7ff");
    grad.addColorStop(0.5, "#8d9cff");
    grad.addColorStop(0.72, "#b761ff");
    grad.addColorStop(1, "#ffc6ff");
    const amplitude = r * min(zoom, 1.3);
    const roll = pitch + yaw * 0.54 + clock * 0.22;
    wave = (u, f) => {
      const phi = u * 2.7 * tau + f * 0.95 + roll;
      const k = sin(u * Math.PI) * amplitude * (0.24 + 0.075 * f);
      const dz = k * cos(phi);
      return [w * (1 / 6 + (u * 2) / 3) + 0.2 * dz, cy + sin(phi) * k + f * amplitude * 0.03, dz];
    };
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = grad;
    for (let j = 0; j < 33; j++) {
      const f = (j - 16) / 8;
      ctx.beginPath();
      for (let i = 0; i <= 110; i++) {
        const [x, y] = wave(i / 110, f);
        ctx.lineTo(x, y);
      }
      ctx.globalAlpha = j % 8 ? 0.16 : 0.67;
      ctx.lineWidth = j % 8 ? 0.52 : 1.05;
      ctx.stroke();
    }
    ctx.restore();
  }

  // A coherent leading pulse and fine tails follow the very same projected
  // strands as the static bridge, including camera pitch and drag rotation.
  function handoff(time) {
    const inbound = deck.dataset.stream === "inbound";
    const colors = palette[Number(inbound)];
    const progress = (max(0, time - transferStarted) / 1500) % 1;
    const edge = min(0.41, (r * zoom * 1.52) / w);
    ctx.lineCap = "round";
    for (let j = 0; j < 7; j++) {
      const head = (progress + j * 0.143) % 1;
      const f = (j - 3) * 0.625;
      const lead = j === 0 || j === 4;
      const alpha = min(1, head * 9, (1 - head) * 9);
      const position = (t) => wave(inbound ? 1 - t : t, f);
      const t = edge + head * (1 - 2 * edge);
      const [x, y, z] = position(t);
      const width = (lead ? 2.6 : 1.4) + z / r;
      const start = max(edge, t - (1 - 2 * edge) * (lead ? 0.19 : 0.095));
      const [sx, sy] = position(start);
      const gradient = ctx.createLinearGradient(sx, sy, x, y);
      gradient.addColorStop(0, colors[0] + "00");
      gradient.addColorStop(0.7, colors[1]);
      gradient.addColorStop(1, colors[3]);
      ctx.beginPath();
      for (let k = 0; k <= 16; k++) {
        const [px, py] = position(start + ((t - start) * k) / 16);
        ctx.lineTo(px, py);
      }
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.strokeStyle = gradient;
      ctx.stroke();
      glow(x, y, width * 8, colors[2], alpha * 0.88);
      disc(x, y, width * 1.16, colors[3], alpha);
    }
  }

  // Fixed-rate rings represent controller state only. No audio is sampled.
  function voiceRings(time, listening) {
    const p = palette[listening ? 0 : 1];
    const base = clamp(w * 0.024, 17, 31);
    glow(w / 2, cy, base * 2.45, p[1], 0.54);
    for (let i = 0; i < 3; i++) {
      const phase = (time / 2100 + i / 3) % 1;
      const d = listening ? 1 - phase : phase;
      ctx.beginPath();
      // Leave the caption below the transfer arrow unobstructed.
      ctx.arc(w / 2, cy, base * (1 + d), 0.36 * tau, 1.14 * tau);
      ctx.globalAlpha = 0.15 + 0.82 * sin(phase * Math.PI);
      ctx.strokeStyle = p[2];
      ctx.lineWidth = 0.7 + 1.05 * (1 - d);
      ctx.stroke();
    }
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    for (const [x, y, z] of stars) {
      const u = (x * w + yaw * 29 * z + w) % w,
        v = (y * h + pitch * 29 * z + h) % h;
      dot(u, v, 0.5 + 1.26 * z, skyColor[Math.floor(4 * z)], 0.16 + 0.56 * z ** 3);
    }
    ctx.globalAlpha = 1;
    bridge();
    const inbound = webEndpoint.classList.contains("active");
    planet(0, !inbound);
    planet(1, inbound);
  }
  function tick(t) {
    if (!inView || document.hidden || deck.hidden || !r || document.getElementById("cinema")?.open) return;
    const voice = deck.dataset.voice;
    const voiceActive = voice === "listening" || voice === "speaking";
    const moving = deck.dataset.stream && !motion.matches && steps.classList.contains("is-transmitting");
    const orbit = rotating && pointers.size === 0;
    const animate = moving || (voiceActive && !motion.matches);
    const elapsed = t - lastProjection;
    const redraw = dirty || (orbit && elapsed >= 48);
    if (redraw || !last || (animate && t - last >= 31)) {
      if (redraw) {
        if (orbit && lastProjection) clock += min(75, elapsed) * 0.001;
        lastProjection = t;
        dirty = false;
        ctx = field;
        draw();
      }
      last = t;
      ctx = output;
      ctx.globalCompositeOperation = "copy";
      ctx.drawImage(sky, 0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      ctx.save();
      if (moving) handoff(t);
      if (voiceActive) voiceRings(motion.matches ? 260 : t, voice === "listening");
      ctx.restore();
    }
    if (orbit || animate) frame = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(frame);
    last = 0;
    // A step can gain or lose an edge without changing speakers.
    dirty = true;
    if (inView && !document.hidden && !deck.hidden) frame = requestAnimationFrame(tick);
    else lastProjection = 0;
  }
  document.addEventListener("visibilitychange", update);
  function act(action) {
    if (action === "spin" || action === "freeze") stoppedByUser = action === "freeze";
    if (action === "spin") rotating = true;
    if (action === "freeze") rotating = false;
    if (action === "reset") {
      yaw = pitch = clock = 0;
      zoom = 1;
    }
    if (action === "zoomIn" || action === "zoomOut")
      zoom = clamp(zoom + (action === "zoomIn" ? 0.16 : -0.16), 0.67, 1.65);
    spin.setAttribute("aria-pressed", String(rotating));
    spin.title = rotating ? "停止自转" : "开始自转";
    canvas.dataset.view = [yaw, pitch, zoom].map((n) => n.toFixed(3)).join(",");
    update();
    return true;
  }
  spin.onclick = () => act(rotating ? "freeze" : "spin");
  reset.onclick = () => act("reset");
  let stoppedByUser = false;
  motion.addEventListener("change", () => {
    rotating = !motion.matches && !stoppedByUser;
    act("motion");
  });
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
  };
  canvas.onpointermove = (e) => {
    const old = pointers.get(e.pointerId);
    if (!old) return;
    if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)[1];
      const distance = (x, y) => Math.hypot(x - other[0], y - other[1]);
      zoom = clamp((zoom * distance(e.clientX, e.clientY)) / max(1, distance(...old)), 0.67, 1.65);
    } else {
      yaw = (yaw + (e.clientX - old[0]) * 0.012) % (2 * tau);
      pitch = clamp(pitch + (e.clientY - old[1]) * 0.012, -1.5, 1.5);
    }
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    act("drag");
  };
  canvas.onlostpointercapture = (e) => {
    pointers.delete(e.pointerId);
    update();
  };
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      zoom = clamp(zoom * Math.exp(-e.deltaY * 0.0019), 0.67, 1.65);
      act("wheel");
    },
    { passive: false },
  );
  canvas.ondblclick = reset.onclick;
  new ResizeObserver(() => {
    if (deck.hidden) return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    dpr = min(2, window.devicePixelRatio || 1);
    sky.width = canvas.width = Math.round(w * dpr);
    sky.height = canvas.height = Math.round(h * dpr);
    for (const c of [output, field]) c.setTransform(dpr, 0, 0, dpr, 0, 0);
    cy = h * 0.43;
    r = min(w * 0.099, h * 0.315);
    buildLattice(r < 58 ? 980 : 2350);
    update();
  }).observe(deck);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    update();
  }).observe(deck);
  act("reset");
  return Object.assign(update, { act });
}
