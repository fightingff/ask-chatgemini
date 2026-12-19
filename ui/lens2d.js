// A software lens for machines without WebGL. Bake the warped disk once in
// units of the shadow radius. Project moving filaments through the same lens.
function createHorizon2D(canvas) {
  const ctx = canvas.getContext("2d");
  const { sin, cos, sqrt, min, max, abs, exp, PI } = Math;
  const tau = PI * 2;
  let seed = 27183;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const noise = Float32Array.from({ length: 65536 }, random);
  function sample(x, y) {
    const u = Math.floor(x),
      v = Math.floor(y);
    x -= u;
    y -= v;
    x *= x * (3 - 2 * x);
    y *= y * (3 - 2 * y);
    const i = (u + v * 256) & 65535;
    return (
      (noise[i] * (1 - x) + noise[(i + 1) & 65535] * x) * (1 - y) +
      (noise[(i + 256) & 65535] * (1 - x) + noise[(i + 257) & 65535] * x) * y
    );
  }
  function surface(w, h, paint) {
    const layer = document.createElement("canvas");
    layer.width = w;
    layer.height = h;
    const c = layer.getContext("2d");
    const im = c.createImageData(w, h);
    for (let y = 0; y < h; ++y)
      for (let x = 0; x < w; ++x) paint(im.data, (y * w + x) * 4, x - w / 2, y - h / 2);
    c.putImageData(im, 0, 0);
    return layer;
  }

  function nebula(p, i, x, y) {
    const side = x > 0;
    const dx = x / 65,
      dy = y / 53;
    const haze = sample(dx, dy);
    let f = 0;
    for (let j = 1; j <= 32; j *= 2) f += (sample((dx + haze) * j, (dy - haze) * j) - 0.48) / j ** 0.64;
    const d = y + x * 0.13 + f * 38;
    const density = exp((-d * d) / 6800) * (0.53 + f) ** 2 * min(abs(x) / 125, 1);
    p[i] = 2 + 22 * density * (side ? 2.2 : 0.15);
    p[i + 1] = 4 + 25 * density * (side ? 0.53 : 1.34);
    p[i + 2] = 13 + 72 * density;
    p[i + 3] = 255;
  }

  // Radius in the emitting plane. The first image is bent up around the
  // shadow, and its more foreshortened reflection appears below it.
  function emission(r, angle) {
    if (r < 1.32 || r > 7.6) return 0;
    const t = r - 1.32;
    const shear = angle * 2 + r * 4;
    const warp = sample(shear, r * 10) * 0.032 + sample(shear * 3, r * 20) * 0.014;
    const q = r + warp;
    const grain =
      sample(q * 19, shear) * 0.52 + sample(q * 55, shear * 3) * 0.34 + sample(q * 136, shear * 8) * 0.14;
    return grain ** 2 * 5 * min(1, t * 10) * exp(-t * 0.78) * min(1, 7.6 - r);
  }
  const radius = 168;
  function plasma(p, i, u, v) {
    const x = u / radius,
      y = v / radius;
    const r = sqrt(x * x + y * y) + 0.0001,
      ray = r - 1;
    if (r > 7 || abs(y) > 2.46) return;
    const radial = y / (y < 0 ? 0.17 : 0.071);
    const a = Math.atan2(y, x);
    const near = 1 / (1 + exp(-y * 36));
    const lens =
      r > 1 ? emission(sqrt(x * x + radial * radial) * (1 - 1.03 / (r * r)), a) * (1.2 - 0.6 * near) : 0;
    const disk = y > -0.2 ? emission(sqrt(x * x + 100 * y * y), a) * 1.68 * near : 0;
    const corona = exp(-abs(ray) * 3.28) * (ray < 0 ? 0.055 : 0.34);
    const ring =
      (0.21 * exp(-abs(ray) * 17) + 1.2 * exp(-abs(ray) * 121) + 4 * exp(-ray * ray * 15700)) *
      (1 - 0.31 * x);
    const opacity = min(1, max(0, 1.53 - r) * 2.9);
    const horizontal = exp((-abs(y) * 3) / (0.7 + abs(x) * 0.22));
    const flare =
      (horizontal * (0.17 + 1.55 * exp(-((x * x - 2.25) ** 2) * 0.67)) + exp(-abs(y) * 26) * 2.4) *
      exp(-x * x * 0.114);
    const lum = ring + corona + (disk + lens) * (0.89 - 0.18 * sin(x)) + flare * (1 - opacity);
    const edge = min(1, max(0, (abs(x) - 1.15) * 0.39));
    const blue = edge * (x < 0 ? 1 : 0.42);
    const purple = x > 0 ? edge : 0;
    const R = lum * (1.86 - blue * 1.65 - purple * 0.51);
    const G = lum * (0.65 + blue * 0.45 - purple * 0.7);
    const B = lum * (0.25 + edge * 1.7);
    const alpha = max(opacity, min(1, lum * 2.2));
    p[i] = ((1 - exp(-R)) * 255) / alpha;
    p[i + 1] = ((1 - exp(-G)) * 255) / alpha;
    p[i + 2] = ((1 - exp(-B)) * 255) / alpha;
    p[i + 3] = 255 * alpha;
  }
  let sky = surface(720, 400, nebula);
  let disk = surface(radius * 14, radius * 5, plasma);
  const trails = Array.from({ length: 860 }, () => [random() * tau, 1.4 + random() ** 1.4 * 4.5, random()]);
  const stars = Array.from({ length: 1280 }, () => [random() * tau, random(), random()]);
  function glow(x, y, r, color, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(0.22, color + "69");
    g.addColorStop(1, color + "00");
    ctx.globalAlpha = a;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function stroke(color, alpha, width) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function draw({
    time = 0,
    tilt = 0,
    yaw = 0,
    zoom = 1,
    side = 0,
    charge = 0,
    blast = 0,
    transfer = -1,
    reduced = false,
  }) {
    if (!sky || !canvas.width || !canvas.height) return;
    const w = canvas.width,
      h = canvas.height,
      r = min(w * 0.18, h * 0.165) * zoom;
    if (reduced) {
      time = 0;
      blast = 0;
    }
    const cyan = "#41e7ff",
      violet = "#d385ff",
      gold = "#ffcc8a";
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, w * 0.5, h * 0.45);
    const width = max(w, h * 1.8) * 1.13;
    ctx.drawImage(sky, -width * (0.5 + yaw * 0.024), -width * (0.269 + tilt * 0.019), width, width / 1.8);
    ctx.globalCompositeOperation = "lighter";
    glow(-2.6 * r, 0, 2.65 * r, "#0061b7", 0.19 - side * 0.14);
    glow(2.6 * r, 0, 2.65 * r, "#8324bc", 0.19 + side * 0.14);
    for (const [a, d, z] of stars) {
      const depth = (d + time * 0.006 * z) % 1;
      const len = depth * width * 0.61 + blast * r;
      const x = cos(a) * len - yaw * w * z * 0.03,
        y = sin(a) * len - tilt * h * z * 0.03;
      const size = (0.31 + z * z * z) * max(1, r / 112);
      ctx.globalAlpha = (0.67 + 0.32 * sin(time * 0.7 + a * 75)) * min(1, depth * 8);
      ctx.fillStyle = z > 0.77 ? "#ffefde" : "#8ccaff";
      ctx.fillRect(x, y, size, size);
      if (z > 0.981) glow(x, y, size * 6, x < 0 ? cyan : violet, 0.48);
      if (blast > 0.05 || charge > 0.05) {
        const pull = (0.22 * blast - 0.056 * charge) * z;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x * (1 + pull), y * (1 + pull));
        stroke(x < 0 ? cyan : violet, 0.56 * max(blast, charge) * z, size * 0.73);
      }
    }
    ctx.rotate(-0.115 + yaw * 0.225 + sin(time * 0.17) * 0.017);
    ctx.scale(r, r * (1 + 0.054 * tilt));
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.drawImage(disk, -7, -2.5, 14, 5);
    ctx.globalCompositeOperation = "lighter";
    const flow = ctx.createLinearGradient(-4, 0, 4, 0);
    flow.addColorStop(0, cyan);
    flow.addColorStop(0.38, gold);
    flow.addColorStop(0.62, gold);
    flow.addColorStop(1, violet);
    for (const [phase, dist, z] of trails) {
      const a = phase + (time * (0.29 + charge * 0.06)) / dist ** 1.5;
      const c = cos(a),
        s = sin(a);
      const x = dist * c,
        y = dist * s * (s < 0 ? 0.17 : 0.1);
      const k = s < 0 ? 0.5 + 0.5 * sqrt(1 + 4.12 / (x * x + y * y)) : 1;
      const dx = x * k,
        dy = y * k;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      const len = (0.007 + 0.049 * z) * (1 + charge + blast * 3);
      ctx.lineTo(dx - len * s, dy + len * c * (s < 0 ? 0.68 : 0.1));
      stroke(flow, (0.065 + 0.31 * z * z) * min(1, abs(s) * 10), (0.36 + z * 0.6) / radius);
    }
    if (transfer >= 0 && transfer <= 1) {
      const sign = side > 0 ? -1 : 1;
      const x = (transfer - 0.5) * 8 * sign;
      const y = -1.2 / sqrt(1 + x * x * 0.87);
      const color = sign > 0 ? cyan : violet;
      glow(x, y, 0.66, color, 0.85);
      glow(x, y, 0.145, "#fffefa", 1);
      for (let n = 0; n < 34; ++n) {
        const u = x - n * 0.035 * sign;
        ctx.beginPath();
        ctx.moveTo(u, -1.2 / sqrt(1 + u * u * 0.87));
        const v = u - 0.035 * sign;
        ctx.lineTo(v, -1.2 / sqrt(1 + v * v * 0.87));
        stroke(color, (1 - n / 34) ** 2, 0.024 * (1 - n / 34));
      }
    }
    if (charge || blast) {
      glow(0, 0, 2.18, side > 0 ? violet : cyan, 0.34 * charge + 0.52 * blast);
      ctx.beginPath();
      ctx.arc(0, 0, 1 + (1 - blast) * 3, 0, tau);
      for (let n = 1; n <= 8; n++) stroke(flow, (0.65 * blast) / (n * n), 0.009 * n * n);
      ctx.beginPath();
      ctx.arc(0, 0, 1.023, 0, tau);
      stroke(gold, 0.55 * charge, 0.035);
    }
    ctx.restore();
  }
  return {
    draw,
    dispose() {
      if (sky) {
        sky.width = disk.width = 0;
        sky = disk = null;
      }
    },
  };
}
