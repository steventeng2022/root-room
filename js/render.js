/* Draws the street. The ground is a true plan, and height is pushed straight up
   the page (a plan oblique drawing), so shadows keep their real shape on the ground. */
(function () {
  const M = window.Model, K = 0.6, TOP = -3.5, BOTTOM = 31, X0 = -5, X1 = 85;
  const SHADE = '#34329c';
  const WALLS = ['#ff8f5e', '#fff0d0', '#f26a5a', '#ffb58a'];

  function shadowOf(ctx, c, s) {
    const f = Math.hypot(s.x, s.y) || 1e-6, t = f / s.z, ux = -s.x / f, uy = -s.y / f;
    ctx.beginPath();
    ctx.ellipse(c.x + ux * c.zc * t, c.y + uy * c.zc * t, Math.hypot(c.r, c.rz * t), c.r, Math.atan2(uy, ux), 0, 7);
    ctx.globalAlpha = c.block * 0.85;
    ctx.fill();
  }

  /* A box's shadow is its footprint swept along the shadow direction. */
  function boxShadow(ctx, b, s) {
    const dx = -s.x / s.z * b.h, dy = -s.y / s.z * b.h;
    const p = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], q = p.map(([x, y]) => [x + dx, y + dy]);
    const poly = v => {
      let a = 0; v.forEach(([x, y], i) => { const [u, w] = v[(i + 1) % v.length]; a += x * w - u * y; });
      (a < 0 ? [...v].reverse() : v).forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
    };
    poly(p); poly(q);
    p.forEach((v, i) => { const j = (i + 1) % 4; poly([v, p[j], q[j], q[i]]); });
  }

  const blobs = new Map();
  function blobsFor(id) {
    if (!blobs.has(id)) {
      const r = M.random(id * 131 + 5);
      blobs.set(id, Array.from({ length: 22 }, (_, i) => {
        const a = i * 2.4 + r() * 0.35, d = Math.sqrt((i + 0.5) / 22) * 0.72;
        return [Math.cos(a) * d, Math.sin(a) * d, 0.27 + r() * 0.08];
      }));
    }
    return blobs.get(id);
  }

  function drawTree(ctx, c, s, ghost) {
    const [dark, mid, light] = M.SPECIES[c.tree.sp].color;
    const cy = c.y - c.zc * K, ry = Math.hypot(c.r, c.rz * K), n = blobsFor(c.tree.id);
    ctx.globalAlpha = ghost ? 0.55 : 1;
    ctx.strokeStyle = '#6b3a2a'; ctx.lineCap = 'round'; ctx.lineWidth = 0.16 + c.d * 0.03;
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x, cy); ctx.stroke();
    const layer = (color, k, ox, oy) => {
      ctx.fillStyle = color; ctx.beginPath();
      for (const [x, y, r] of n) {
        const px = c.x + (x * k + ox) * c.r, py = cy + (y * k + oy) * ry, R = r * k * (c.r + ry) / 2;
        ctx.moveTo(px + R, py); ctx.arc(px, py, R, 0, 7);
      }
      ctx.fill();
    };
    const lx = s.x, ly = s.y * 0.6 - s.z * 0.35;
    layer(dark, 1, 0, 0); layer(mid, 0.82, lx * 0.13, ly * 0.16);
    ctx.fillStyle = light; ctx.beginPath();
    n.forEach(([x, y, r], i) => {
      if (i % 2) return;
      const px = c.x + (x * 0.62 + lx * 0.26) * c.r, py = cy + (y * 0.62 + ly * 0.3) * ry, R = r * 0.42 * (c.r + ry) / 2;
      ctx.moveTo(px + R, py); ctx.arc(px, py, R, 0, 7);
    });
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawBuilding(ctx, b, i, s) {
    const h = b.h * K, w = b.x1 - b.x0, lit = s.y > 0;
    ctx.fillStyle = WALLS[i % 4]; ctx.fillRect(b.x0, b.y0 - h, w, b.y1 - b.y0);
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(b.x0 + .5, b.y0 - h + .5, w - 1, b.y1 - b.y0 - 1);
    ctx.fillStyle = WALLS[i % 4]; ctx.fillRect(b.x0, b.y1 - h, w, h);
    const n = Math.max(2, Math.round(w / 2.6)), step = w / n, floors = b.h > 5.8 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const x = b.x0 + k * step + step * .24;
      for (let f = 0; f < floors; f++) {
        ctx.fillStyle = '#34329c'; ctx.fillRect(x, b.y1 - h + .55 + f * 1.75, step * .52, .95);
      }
    }
    if (!lit) { ctx.globalAlpha = .5; ctx.fillStyle = SHADE; ctx.fillRect(b.x0, b.y1 - h, w, h); ctx.globalAlpha = 1; }
    ctx.fillStyle = i % 2 ? '#e0322b' : '#1c1a4a';
    ctx.fillRect(b.x0 + .6, b.y1 - 1.35, w - 1.2, .5);
  }

  function drawWalker(ctx, w, lit) {
    ctx.strokeStyle = '#1c1a4a'; ctx.lineWidth = .16; ctx.lineCap = 'round';
    const sw = Math.sin(w.step) * .28;
    ctx.beginPath(); ctx.moveTo(w.x - sw, w.y); ctx.lineTo(w.x, w.y - .55); ctx.lineTo(w.x + sw, w.y); ctx.stroke();
    ctx.fillStyle = lit > .5 ? '#e0322b' : '#ffffff';
    ctx.beginPath(); ctx.roundRect(w.x - .32, w.y - 1.35, .64, .95, .28); ctx.fill();
    ctx.beginPath(); ctx.arc(w.x, w.y - 1.68, .3, 0, 7); ctx.fill();
  }

  window.Street = class {
    constructor(canvas) { this.c = canvas; this.ctx = canvas.getContext('2d'); }
    fit() {
      const w = this.c.clientWidth, r = Math.min(2, devicePixelRatio || 1);
      this.s = w / (X1 - X0);
      const h = Math.round(this.s * (BOTTOM - TOP));
      this.c.style.height = h + 'px'; this.c.width = w * r; this.c.height = h * r; this.r = r;
    }
    ground(e) {
      const b = this.c.getBoundingClientRect();
      return { x: (e.clientX - b.left) / this.s + X0, y: (e.clientY - b.top) / this.s + TOP };
    }
    draw({ sun, list, ghost, focus, active, walkers, tip }) {
      const { ctx, s, r } = this, W = X1 - X0;
      ctx.setTransform(s * r, 0, 0, s * r, -X0 * s * r, -TOP * s * r);
      const rect = (c, y, h, x = X0, w = W) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
      rect('#ffd02e', TOP, BOTTOM - TOP);
      rect('#ffe58a', 10, 4); rect('#ffe58a', 24, 4);
      rect('#f5b915', 14, 10);
      rect('#fff6d6', 13.9, .2); rect('#fff6d6', 23.9, .2);
      for (let x = -4; x < X1; x += 5) rect('#fff6d6', 18.9, .2, x, 2.4);
      for (let i = 0; i < 7; i++) rect('#fff6d6', 14.6 + i * 1.3, .7, 35.2, 3.6);
      ctx.strokeStyle = 'rgba(28,26,74,.13)'; ctx.lineWidth = .05; ctx.beginPath();
      for (let x = -4; x < X1; x += 2) { ctx.moveTo(x, 10); ctx.lineTo(x, 12.5); ctx.moveTo(x, 25.5); ctx.lineTo(x, 28); }
      ctx.stroke();
      for (const y of M.STRIPS) rect('rgba(107,58,42,.22)', y - .5, 1);

      ctx.save(); ctx.beginPath(); ctx.rect(X0, 10, W, BOTTOM); ctx.clip();   // no ground is visible behind the back row
      ctx.fillStyle = SHADE;
      ctx.globalAlpha = .85; ctx.beginPath(); M.BUILDINGS.forEach(b => boxShadow(ctx, b, sun)); ctx.fill();
      for (const c of list) shadowOf(ctx, c, sun);
      ctx.restore();

      M.BUILDINGS.forEach((b, i) => { if (b.y0 < 20) drawBuilding(ctx, b, i, sun); });
      // The near row is cut down to its footprint so it can't hide the sidewalk.
      M.BUILDINGS.forEach((b, i) => {
        if (b.y0 < 20) return;
        rect(WALLS[(i + 1) % 4], 28.3, 5, b.x0, b.x1 - b.x0); rect('#1c1a4a', 28.3, .22, b.x0, b.x1 - b.x0);
      });
      for (const c of list) {
        const on = active === c.tree.id;
        ctx.fillStyle = on ? '#e0322b' : '#6b3a2a'; ctx.beginPath(); ctx.ellipse(c.x, c.y, on ? .85 : .6, on ? .6 : .42, 0, 0, 7); ctx.fill();
      }
      const things = [...list.map(c => ({ y: c.y, f: () => drawTree(ctx, c, sun) })),
        ...walkers.map(w => ({ y: w.y, f: () => drawWalker(ctx, w, M.light(w.x, w.y, sun, list)) }))];
      if (ghost) things.push({ y: ghost.y, f: () => drawTree(ctx, ghost, sun, true) });
      things.sort((a, b) => a.y - b.y).forEach(t => t.f());
      if (tip) this.tip(...tip);
      if (focus) { ctx.strokeStyle = '#e0322b'; ctx.lineWidth = .25; ctx.strokeRect(focus.x - 1, focus.y - 1, 2, 2); }
    }
  };
  /* First-visit label pointing at an empty planting spot. */
  window.Street.prototype.tip = function (x, y, text) {
    const { ctx, s } = this, u = 1 / s;                       // u = one screen pixel in metres
    ctx.font = `800 ${16 * u}px Overpass, sans-serif`;
    const w = ctx.measureText(text).width + 28 * u, h = 38 * u, top = y - 22 * u - h;
    ctx.fillStyle = '#1c1a4a';
    ctx.beginPath(); ctx.roundRect(x - w / 2, top, w, h, 8 * u);
    ctx.moveTo(x - 9 * u, top + h - u); ctx.lineTo(x + 9 * u, top + h - u); ctx.lineTo(x, y - 9 * u); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, top + h / 2 + u);
    ctx.strokeStyle = '#1c1a4a'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.arc(x, y, 7 * u, 0, 7); ctx.stroke();
  };
  window.Street.tree = (ctx, sp, x, y, dims) => drawTree(ctx, { ...dims, x, y, tree: { id: 3, sp } }, { x: -.5, y: 0, z: .85 });
})();
