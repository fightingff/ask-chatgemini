// Two independent filament fields. Cache the dense static layers and animate
// only travelling highlights, so the display stays light on laptop screens.
(() => {
  const canvas = document.getElementById("universe"),
    ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)"),
    tau = 2 * Math.PI;
  const layer = document.createElement("canvas"),
    c = layer.getContext("2d");
  let w,
    h,
    dpr,
    r,
    cy,
    cx,
    phone,
    id,
    visible = true,
    seed = 213,
    time = 0,
    mouse = 0,
    shift = 0;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const mix = (a, b, u) => a + (b - a) * u;
  const colors = [
    ["#1a60f5", "#14dff6", "#61fff3", "#bcfffc"],
    ["#5227ed", "#9240f9", "#e19aff", "#ffdeff"],
  ];
  function haze(x, y, size, color, alpha) {
    const g = c.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, color);
    g.addColorStop(1, color + "00");
    c.fillStyle = g;
    c.globalAlpha = alpha;
    c.fillRect(x - size, y - size, size * 2, size * 2);
  }
  function orb(side) {
    const p = colors[side],
      rot = side ? -0.42 : 0.48;
    c.save();
    c.translate(side ? w - cx : cx, cy);
    c.rotate(rot);
    haze(0, 0, 2.14 * r, p[0], 0.21);
    haze(0, 0, 1.44 * r, p[1], 0.14);
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 210; i++) {
      const f = i / 210,
        offset = f * tau;
      const tilt = 1.35 * Math.sin(offset + 0.44),
        lineWidth = i % 19 === 0 ? 1 : 0.45;
      c.lineWidth = lineWidth;
      c.strokeStyle = p[i % 7 === 0 ? 2 : i % 2];
      c.beginPath();
      for (let j = 0; j <= 220; j++) {
        const a = (tau * j) / 220,
          v = offset + 0.7 * Math.sin(a * 3 + side) + 0.45 * Math.cos(a * 2);
        const dist =
          r *
          (0.805 +
            0.104 * Math.cos(v + a * 2) +
            0.05 * Math.sin(v * 3 - a * 2) +
            0.023 * Math.sin(a * 6 + v));
        const x = dist * Math.cos(a),
          y = dist * Math.sin(a) * (0.78 + 0.19 * Math.cos(v)) + 0.12 * r * Math.sin(a * 2 + v);
        const ux = x * Math.cos(tilt) - y * Math.sin(tilt),
          uy = x * Math.sin(tilt) + y * Math.cos(tilt);
        c.lineTo(ux, uy);
        if (rand() < 0.053) {
          c.globalAlpha = rand() ** 2 * 0.95;
          c.fillStyle = p[1 + Math.floor(rand() * 3)];
          const s = 0.6 + rand() ** 3 * 1.65;
          c.fillRect(ux, uy, s, s);
        }
      }
      c.globalAlpha = i % 19 === 0 ? 0.4 : 0.066;
      c.stroke();
    }
    for (let j = 0; j < 6; j++) {
      c.beginPath();
      c.ellipse(
        0,
        0,
        r * (1.38 + j * 0.038),
        r * (0.4 + j * 0.038),
        (side ? -0.81 : 0.81) + j * 0.021,
        0,
        tau,
      );
      c.lineWidth = j === 1 ? 0.98 : 0.55;
      c.strokeStyle = p[1 + (j % 2)];
      c.globalAlpha = j === 1 ? 0.62 : 0.25;
      c.stroke();
    }
    for (let j = 0; j < 2400; j++) {
      let a = tau * rand(),
        d = r * (0.74 + rand() ** 3 * 0.74 + 0.075 * Math.sin(a * 5)),
        s = rand() ** 3 * 1.65 + 0.25;
      c.globalAlpha = rand() * 0.87;
      c.fillStyle = p[Math.floor(rand() * 4)];
      c.fillRect(Math.cos(a) * d, Math.sin(a) * d, s, s);
    }
    c.globalCompositeOperation = "source-over";
    haze(0, 0, 0.84 * r, "#06091c", 0.94);
    haze(0, 0, 0.5 * r, "#07091b", 0.94);
    c.restore();
  }
  function thread(t, j, side) {
    const x = t * w * 0.63,
      f = j / 78,
      a = t * 5.8 + f * 2.25 + side * 0.4;
    const y =
      cy +
      (0.34 +
        1.4 * t +
        0.59 * Math.sin(a - 1.6) +
        0.27 * Math.cos(a * 1.1 + f * 2) +
        0.32 * Math.sin(t * 10 - f * 3 + side)) *
        r;
    return [side ? w - x : x, y];
  }
  function init() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    dpr = Math.min(devicePixelRatio, 2);
    seed = 213;
    canvas.width = layer.width = w * dpr;
    canvas.height = layer.height = h * dpr;
    c.scale(dpr, dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    phone = w <= 650;
    cx = w * (phone ? 0.24 : w <= 790 ? 0.05 : w <= 990 ? 0.1 : 0.14);
    cy = h * (phone ? 0.78 : 0.49);
    r = phone ? Math.min(w * 0.15, 78) : Math.min(166, w * 0.108);
    c.globalAlpha = 1;
    for (let k = 0; k < w * 1.2; k++) {
      const x = rand() * w,
        y = rand() * h,
        s = 0.35 + rand() ** 5 * 1.5;
      c.fillStyle = rand() < 0.45 ? "#9ed8ff" : "#e4d7ff";
      c.globalAlpha = (0.15 + 0.65 * rand()) * (0.23 + Math.abs(x / w - 0.5) * 1.6);
      c.fillRect(x, y, s, s);
    }
    for (let i = 0; i < 2; i++) {
      const p = colors[i];
      c.save();
      c.globalCompositeOperation = "lighter";
      for (let j = 0; j < 78; j++) {
        c.beginPath();
        const grad = c.createLinearGradient(i ? w : 0, 0, w * 0.5, 0);
        grad.addColorStop(0, p[j % 3]);
        grad.addColorStop(0.5, p[1]);
        grad.addColorStop(1, p[0] + "00");
        c.strokeStyle = grad;
        c.lineWidth = j % 13 ? 0.53 : 1.15;
        for (let a = 0; a <= 280; a++) {
          const [x, y] = thread(a / 280, j, i);
          c.lineTo(x, y);
          if (rand() < 0.027) {
            c.globalAlpha = rand() ** 2 * (1 - a / 280) * 0.84;
            c.fillStyle = p[2];
            c.fillRect(x, y + rand() * 24, 1.25, 1.25);
          }
        }
        c.globalAlpha = j % 13 ? 0.13 : 0.43;
        c.stroke();
      }
      c.restore();
      orb(i);
    }
    draw(1);
  }
  function draw(now) {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(layer, 0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    shift = mix(shift, mouse, 0.05);
    for (let side = 0; side < 2; side++) {
      const p = colors[side];
      ctx.save();
      ctx.translate(side ? w - cx : cx, cy);
      ctx.rotate(side ? -0.42 : 0.48);
      for (let k = 0; k < 74; k++) {
        const a = now * (k % 2 ? 0.00019 : -0.00016) * (1 + (k % 4)) + k * 2.4 + shift;
        const ring = k % 3 === 0,
          dr = r * (0.79 + 0.09 * Math.cos(a * 3 + k));
        const x = (ring ? r * 1.47 : dr) * Math.cos(a),
          y = (ring ? r * 0.47 : dr) * Math.sin(a);
        ctx.save();
        if (ring) ctx.rotate(side ? -0.77 : 0.88);
        ctx.fillStyle = p[(k % 2) + 2];
        ctx.globalAlpha = 0.63 + 0.35 * Math.cos(a * 4);
        if (k % 12 === 0) {
          ctx.shadowColor = p[1];
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(x, y, 2.6, 0, tau);
          ctx.fill();
        } else ctx.fillRect(x, y, 1.4, 1.4);
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.globalCompositeOperation = "source-over";
  }
  function tick(ts) {
    if (ts - time > 40) {
      draw(ts);
      time = ts;
    }
    id = requestAnimationFrame(tick);
  }
  function resume() {
    cancelAnimationFrame(id);
    if (!reduce.matches && visible && !document.hidden) id = requestAnimationFrame(tick);
  }
  let debounce;
  window.addEventListener("resize", () => {
    clearTimeout(debounce);
    debounce = setTimeout(init, 100);
  });
  window.addEventListener("pointermove", (e) => (mouse = (e.clientX / w - 0.5) * 0.65), { passive: true });
  document.addEventListener("visibilitychange", resume);
  reduce.addEventListener("change", resume);
  init();
  resume();
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    resume();
  }).observe(canvas);
})();
