{
  const M = window.Model, $ = id => document.getElementById(id), START = 2027, KEY = 'root-room-1';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GOALS = [10, 25, 40], MODES = ['max', 'best', 'count', 'hand'], MIN = 20000, MAX = 400000;
  const INK = '#1c1a4a', SHADE = '#4443b0', HOT = '#e0322b', SUN = '#ffd02e', SOIL = '#c98a00';

  const fresh = () => ({ city: 'phoenix', up: 0, care: 'all', goal: 25, budget: 150000, prices: { ...M.PRICES }, sp: 'plane', mode: 'max', trees: [], soil: M.PIT });

  /* Saved plans and shared links are untrusted, so every field is checked. */
  function clean(o) {
    if (!o || typeof o !== 'object') return null;
    const p = fresh(), within = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
    if (Object.hasOwn(M.CITIES, o.city)) p.city = o.city;
    if ([0, 45, 90, 135].includes(o.up)) p.up = o.up;
    if (['all', 'lose', 'replant'].includes(o.care)) p.care = o.care;
    if (GOALS.includes(o.goal)) p.goal = o.goal;
    if (within(o.budget, MIN, MAX)) p.budget = Math.round(o.budget / 5000) * 5000;
    if (within(o.prices?.tree, 100, 20000)) p.prices.tree = o.prices.tree;
    if (within(o.prices?.soil, 50, 5000)) p.prices.soil = o.prices.soil;
    if (Object.hasOwn(M.SPECIES, o.sp)) p.sp = o.sp;
    if (MODES.includes(o.mode)) p.mode = o.mode;
    if (Array.isArray(o.trees)) p.trees = o.trees.slice(0, M.MAX_TREES)
      .filter(t => t && Object.hasOwn(M.SPECIES, t.sp) && t.x >= 0 && t.x <= M.LENGTH && (t.side === 0 || t.side === 1))
      .map((t, i) => ({ id: i + 1, x: Math.round(t.x), side: t.side, sp: t.sp }));
    return p;
  }
  const pack = p => [p.city, p.up, p.care, p.goal, p.budget, p.prices.tree, p.prices.soil, p.sp, p.mode, p.trees.map(t => [t.x, t.side, t.sp].join('.')).join('_')].join('~');
  function unpack(s) {
    const [city, up, care, goal, budget, tree, soil, sp, mode, trees = ''] = s.split('~');
    return clean({ city, up: +up, care, goal: +goal, budget: +budget, prices: { tree: +tree, soil: +soil }, sp, mode,
      trees: trees.split('_').filter(Boolean).map(t => { const [x, side, sp] = t.split('.'); return { x: +x, side: +side, sp }; }) });
  }
  function fromLink() {
    if (!location.hash.startsWith('#plan=')) return null;
    try { return unpack(decodeURIComponent(location.hash.slice(6))); } catch { return null; }
  }

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage may be blocked */ }
  let plan = fromLink() || clean(saved?.plan) || fresh();
  let year = plan.goal, shown = year, hour = 15, data = [], mix = null, undo = [], held = null;
  let ghost = null, active = null, focus = null, drag = null, playing = false, visible = true, dirty = true, last = 0;
  let touched = !!saved?.touched;

  const street = new window.Street($('street'));
  const walkers = [[8, 11.6, 1.1], [47, 11, -.9], [70, 11.8, 1], [22, 26.6, -1], [55, 27.2, 1.2], [38, 26.9, .85]]
    .map(([x, y, v]) => ({ x, y, v, step: x }));

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ plan, touched })); } catch { /* fine */ } };
  const say = t => { $('status').textContent = t; };
  const named = sp => sp === 'plane' ? 'London plane' : M.SPECIES[sp].name.toLowerCase();
  const plural = sp => M.SPECIES[sp].name.replace(/^(?!London|Crape myrtle)./, c => c.toLowerCase()).replace('Crape', 'crape').replace(/birch$/, 'birche') + 's';
  const pct = v => Math.round(v * 100) + '%';
  const usd = v => '$' + Math.round(v).toLocaleString('en-US');
  const trees = n => n + (n === 1 ? ' tree' : ' trees');
  const room = v => (v < 10 ? Math.round(v * 10) / 10 : Math.round(v)) + ' m³';
  const most = () => M.mostTrees(plan, plan.goal);

  /* ---- The mix: the best street for every number of trees this budget can pay for ----
     Worked out in short slices so the page never freezes. */
  const cache = new Map();
  const keyOf = p => JSON.stringify([p.city, p.up, p.care, p.goal, p.budget, p.prices.tree, p.prices.soil, p.sp]);
  function work(p, done) {
    const key = keyOf(p);
    if (cache.has(key)) { done(cache.get(key)); return () => {}; }
    const n = M.mostTrees(p, p.goal), list = [], job = { ...p, prices: { ...p.prices } };
    let stopped = false;
    const slice = () => {
      if (stopped) return;
      const t = performance.now();
      while (list.length < n && performance.now() - t < 14) list.push(M.streetFor(job, list.length + 1, job.sp, job.goal));
      if (list.length < n) return void setTimeout(slice);
      const best = list.reduce((a, b) => b.shade > a.shade ? b : a, list[0]), max = list[n - 1];
      const out = { key, list, best, max, line: max ? curveOf({ ...job, soil: max.soil, trees: max.trees }) : [] };
      cache.set(key, out); if (cache.size > 40) cache.delete(cache.keys().next().value);
      done(out);
    };
    setTimeout(slice);
    return () => { stopped = true; };
  }

  /* With losses, shade is an average over possible futures, sampled every 5 years. */
  function curveOf(p) {
    if (p.care === 'all') return M.curve(p);
    const at = Array.from({ length: 11 }, (_, i) => M.expected(p, i * 5));
    return Array.from({ length: 51 }, (_, y) => { const i = Math.min(9, Math.floor(y / 5)), f = y / 5 - i; return at[i] * (1 - f) + at[i + 1] * f; });
  }

  let stop = () => {}, wait = 0;
  function startMix() {
    stop(); clearTimeout(wait);
    if (mix?.key === keyOf(plan)) return arrived(mix);
    if (cache.has(keyOf(plan))) return arrived(cache.get(keyOf(plan)));
    $('mixChart').style.opacity = .45;
    wait = setTimeout(() => { stop = work(plan, arrived); }, 60);
  }
  function arrived(m) {
    mix = m; $('mixChart').style.opacity = 1;
    if (plan.mode === 'best' && m.best && !sameTrees(plan.trees, m.best.trees)) { use(m.best); draw(); }
    offer(); mixChart(); mixTable(); chart(); save();
  }
  const sameTrees = (a, b) => a.length === b.length && a.every((t, i) => t.x === b[i].x && t.side === b[i].side && t.sp === b[i].sp);
  const ready = () => mix?.key === keyOf(plan);
  const use = r => { plan.trees = r.trees.map(t => ({ ...t })); plan.soil = r.soil; };

  /* Re-lay the street after the budget or the conditions change, keeping the current strategy. */
  function replan() {
    const n = most();
    if (!n) plan.trees = [];
    else if (plan.mode === 'hand') {
      if (plan.trees.length > n) { plan.trees = plan.trees.slice(0, n); say(`This budget pays for ${trees(n)} at most, so the last ones were removed.`); }
    } else {
      const want = plan.mode === 'max' ? n : Math.max(1, Math.min(n, plan.trees.length || n));
      const hit = cache.get(keyOf(plan));
      use(hit ? (plan.mode === 'best' ? hit.best : hit.list[want - 1]) : M.streetFor(plan, want, plan.sp, plan.goal));
    }
    draw(); startMix();
  }
  function draw() {
    plan.soil = M.soilEach(plan, plan.trees.length, plan.goal);
    data = curveOf(plan); save(); sync(); numbers(); money(); offer(); mixChart(); chart(); dirty = true;
  }
  const remember = () => { undo.push(JSON.stringify(plan)); if (undo.length > 60) undo.shift(); };
  function change(fn) { remember(); touched = true; fn(); say(''); replan(); }

  function sync() {
    for (const id of ['city', 'up', 'care', 'goal']) $(id).value = plan[id];
    $('budget').value = plan.budget; $('budgetOut').textContent = usd(plan.budget);
    for (const [id, k] of [['pTree', 'tree'], ['pSoil', 'soil']]) if (document.activeElement !== $(id)) $(id).value = plan.prices[k];
    $('sp-' + plan.sp).checked = true;
    $('count').max = Math.max(1, most()); $('count').value = plan.trees.length; $('count').disabled = most() < 2;
    $('count').setAttribute('aria-valuetext', `${trees(plan.trees.length)} with ${room(plan.soil)} of soil each, ${pct(data[plan.goal])} shaded in ${START + plan.goal}`);
    $('most').setAttribute('aria-pressed', plan.mode === 'max'); $('best').setAttribute('aria-pressed', plan.mode === 'best');
    $('undo').disabled = !undo.length;
  }
  function numbers() {
    $('hMoney').textContent = usd(plan.budget); $('hTrees').textContent = trees(plan.trees.length);
    $('hPct').textContent = pct(data[year]); $('hYear').textContent = 'in ' + (START + year);
    const clock = String(Math.floor(hour)).padStart(2, '0') + ':' + String(hour % 1 * 60).padStart(2, '0');
    $('hourOut').textContent = clock;
    const [far, near] = M.sides(plan, year), [far0, near0] = M.sides({ ...plan, trees: [] }, year);
    $('sides').innerHTML = `From 10:00 to 16:00 in ${START + year}, the far sidewalk is <b>${pct(far)}</b> shaded and the near one <b>${pct(near)}</b>. Without trees, buildings alone give them ${pct(far0)} and ${pct(near0)}.`;
    $('fSoil').textContent = room(plan.soil);
    $('fStorm').textContent = Math.round(M.stormDepth(plan)) + ' mm';
    $('fGap').textContent = M.longestGap(plan, year, hour) + ' m';
    $('fGapText').textContent = `longest walk without shade at ${clock} in ${START + year}`;
    const half = data.findIndex(v => v >= .5);
    $('fHalf').textContent = half < 0 ? 'Not by ' + (START + M.SPAN) : START + half;
    $('fHalfText').textContent = half < 0 ? 'does shade reach half the sidewalk' : 'first summer with half the sidewalk shaded';
    $('year').value = year; $('year').setAttribute('aria-valuetext', `${START + year}, ${pct(data[year])} shaded`);
  }

  /* The headline says what the money buys. This line says what else it could buy. */
  function offer() {
    const at = START + plan.goal, el = $('offer'), btn = $('show');
    btn.hidden = true;
    if (!most()) { el.textContent = 'This budget is too small to plant a tree at these prices.'; return; }
    if (!ready()) { el.textContent = 'Working out what else the same money could buy.'; return; }
    const { best, max } = mix, now = data[plan.goal];
    if (best.shade > now + .005) {
      el.innerHTML = best.shade < now + .02 ? `On this street the choice makes little difference. The best mix we found, <b>${trees(best.n)}</b>, would shade <b>${pct(best.shade)}</b> by ${at}.` : `Spend the same money on <b>${trees(best.n)}</b> with ${best.soil > plan.soil ? 'more room for their roots' : 'less soil each'}, and <b>${pct(best.shade)}</b> could be shaded by ${at}.`;
      btn.hidden = false;
    } else if (best.n === max.n) el.textContent = `For this street, planting as many trees as the budget allows is also the best mix we found.`;
    else if (best.shade < max.shade + .03) el.innerHTML = `That's the best mix we found, but only just. As many trees as possible (${max.n}) would shade <b>${pct(max.shade)}</b> by ${at}.`;
    else el.innerHTML = `That's the best mix we found. Plant as many trees as possible instead, and the same money shades <b>${pct(max.shade)}</b> by ${at}.`;
  }

  function money() {
    const c = M.costs(plan, plan.goal), left = Math.max(0, plan.budget - c.total);
    const parts = [['Planting', c.planting, SHADE], ['Root room', c.soil, SOIL], ['Replacing dead trees', c.replacing, HOT], ['Not spent', left, '#c9c7e0']].filter(p => p[1] >= 1);
    $('money').innerHTML = `<div class="split" aria-hidden="true">${parts.map(([, v, k]) => `<i style="flex:${v} 0 0;background:${k}"></i>`).join('')}</div>
      <ul>${parts.map(([t, v, k]) => `<li style="--c:${k}">${t} <b>${usd(v)}</b></li>`).join('')}</ul>`;
  }

  /* ---- Charts. Both line up with the slider under them. ---- */
  const STYLE = `<style>text{font:14px Overpass,sans-serif;fill:${INK}}.now{font-weight:800;font-size:17px}.sub{font-size:13px}</style>`;
  const P = 13;
  let mixX = null;
  function mixChart(hover) {
    const svg = $('mixChart'), w = svg.clientWidth, h = 220, base = h - 42, top = 30;
    if (!w || !mix?.list.length) { svg.innerHTML = ''; return; }
    const { list, best } = mix, n = list.length, now = data[plan.goal], cur = plan.trees.length, ok = ready();
    const hi = Math.max(.3, Math.ceil((Math.max(best.shade, ok ? now : 0) + .04) * 10) / 10);
    const X = k => n < 2 ? w / 2 : P + (w - 2 * P) * (k - 1) / (n - 1), Y = v => base - (base - top) * v / hi;
    mixX = x => n < 2 ? 1 : Math.max(1, Math.min(n, Math.round(1 + (x - P) / (w - 2 * P) * (n - 1))));
    let s = '';
    for (let v = .2; v < hi - .01; v += .2) s += `<path d="M${P} ${Y(v)}H${w - P}" stroke="#d9d7ee"/>`;
    s += `<path d="M${P} ${base}H${w - P}" stroke="${INK}"/><path d="${list.map((r, i) => `${i ? 'L' : 'M'}${X(r.n).toFixed(1)} ${Y(r.shade).toFixed(1)}`).join('')}" fill="none" stroke="${SHADE}" stroke-width="3" stroke-linejoin="round"/>`;
    for (let v = .2; v < hi - .01; v += .2) s += `<text class="sub" x="${w}" y="${Y(v) + 14}" text-anchor="end" stroke="#fff" stroke-width="4" paint-order="stroke">${pct(v)} shaded</text>`;
    const step = [1, 2, 5, 10, 20].find(q => n / q * 92 <= w) || 20, ticks = [];
    for (let k = step === 1 ? 1 : step; k <= n; k += step) ticks.push(k);
    if (ticks[0] > 1 && X(ticks[0]) - X(1) > 96) ticks.unshift(1);
    for (const k of ticks) {
      const a = X(k) < 45 ? 'start' : X(k) > w - 45 ? 'end' : 'middle', x = a === 'start' ? 0 : a === 'end' ? w : X(k);
      s += `<text x="${x}" y="${base + 18}" text-anchor="${a}">${trees(k)}</text><text class="sub" x="${x}" y="${base + 35}" text-anchor="${a}">${room(list[k - 1].soil)} each</text>`;
    }
    const label = (x, y, t, cls = 'now') => { const a = x > w * .62 ? 'end' : x < w * .2 ? 'start' : 'middle'; return `<text class="${cls}" x="${a === 'end' ? x + 8 : a === 'start' ? x - 8 : x}" y="${y}" text-anchor="${a}" stroke="#fff" stroke-width="5" paint-order="stroke">${t}</text>`; };
    const dot = (k, v, fill) => `<circle cx="${X(k)}" cy="${Y(v)}" r="7" fill="${fill}" stroke="${INK}" stroke-width="3"/>`;
    const same = ok && cur === best.n && Math.abs(now - best.shade) < .005;
    s += dot(best.n, best.shade, SUN) + label(X(best.n), Y(best.shade) - 15, `${same ? 'You: best mix' : 'Best mix'}, ${pct(best.shade)}`);
    if (ok && cur && !same) s += dot(cur, now, HOT) + label(X(cur), Y(now) + (now > .1 ? 27 : -15), `You: ${trees(cur)}, ${pct(now)}`);
    if (hover) {
      const r = list[hover - 1];
      s += `<path d="M${X(hover)} ${top}V${base}" stroke="${INK}" stroke-dasharray="3 4"/>` + label(X(hover), 13, `${trees(r.n)}, ${room(r.soil)} each: ${pct(r.shade)}`, 'sub');
    }
    svg.innerHTML = STYLE + s;
  }
  function mixTable() {
    $('mixTable').innerHTML = `<thead><tr><th scope="col">Trees</th><th scope="col">Soil each</th><th scope="col">Shade in ${START + plan.goal}</th></tr></thead><tbody>` +
      mix.list.map(r => `<tr><td>${r.n}</td><td>${room(r.soil)}</td><td>${pct(r.shade)}${r === mix.best ? ', best' : ''}</td></tr>`).join('') + '</tbody>';
  }
  function chart() {
    const svg = $('chart'), w = svg.clientWidth, h = 132, base = h - 22, top = 20;
    if (!w) return;
    const other = ready() && mix.line.length && !sameTrees(plan.trees, mix.max.trees) ? mix.line : null;
    const hi = Math.max(.6, ...data, ...(other || []));
    const X = y => P + (w - 2 * P) * y / M.SPAN, Y = v => base - (base - top) * v / hi;
    const line = d => d.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
    const v = data[year], right = year > 30, step = w < 460 ? 25 : 10;
    let s = `<path d="${line(data)}L${X(50)} ${base}L${X(0)} ${base}Z" fill="${SHADE}"/>`;
    s += `<path d="M${P} ${Y(.5)}H${w - P}" stroke="${INK}" stroke-dasharray="2 5"/><text x="${P}" y="${Y(.5) - 5}">Half shaded</text>`;
    if (other) s += `<path d="${line(other)}" fill="none" stroke="#fff" stroke-width="6"/><path d="${line(other)}" fill="none" stroke="${HOT}" stroke-width="3"/>`;
    for (let y = 0; y <= 50; y += step) s += `<text x="${X(y)}" y="${h - 5}" text-anchor="${y ? y === 50 ? 'end' : 'middle' : 'start'}">${START + y}</text>`;
    s += `<path d="M${X(year)} ${top - 6}V${base}" stroke="${INK}" stroke-width="2"/><circle cx="${X(year)}" cy="${Y(v)}" r="6" fill="${SUN}" stroke="${INK}" stroke-width="3"/>`;
    s += `<text class="now" x="${X(year) + (right ? -8 : 8)}" y="14" text-anchor="${right ? 'end' : 'start'}">${pct(v)}${w < 460 && other ? '' : ` in ${START + year}`}${other ? `, red ${w < 460 ? '' : 'line '}${pct(other[year])}` : ''}</text>`;
    svg.innerHTML = STYLE + s;
  }

  function setYear(y) { year = Math.max(0, Math.min(M.SPAN, y)); numbers(); chart(); dirty = true; }
  function play(on) {
    playing = on; $('play').textContent = on ? 'Pause' : 'Grow';
    if (on && year >= M.SPAN) setYear(0);
    shown = year;
  }

  /* ---- Planting by hand ---- */
  const near = (x, side, r = 1.6, skip) => plan.trees.find(t => t.id !== skip && t.side === side && Math.abs(t.x - x) < r);
  function plant(x, side) {
    x = Math.round(x);
    if (x < 0 || x > M.LENGTH) return;
    if (!most()) return say('This budget is too small to plant a tree at these prices.');
    if (plan.trees.length >= most()) return say(`This budget pays for ${trees(most())} at most. Remove one or raise the budget.`);
    if (near(x, side, 2)) return say('Too close to the next tree. Leave at least 2 m.');
    const before = data[year], soil = plan.soil;
    change(() => { plan.mode = 'hand'; plan.trees.push({ id: Math.max(0, ...plan.trees.map(t => t.id)) + 1, x, side, sp: plan.sp }); });
    say(`Planted a ${named(plan.sp)}. Soil for each tree went from ${room(soil)} to ${room(plan.soil)}, and shade in ${START + year} from ${pct(before)} to ${pct(data[year])}.`);
  }
  function remove(t) {
    const before = data[year], soil = plan.soil;
    change(() => { plan.mode = 'hand'; plan.trees = plan.trees.filter(o => o !== t); });
    active = null;
    say(plan.trees.length ? `Removed a ${named(t.sp)}. Soil for each tree went from ${room(soil)} to ${room(plan.soil)}, and shade in ${START + year} from ${pct(before)} to ${pct(data[year])}.` : 'No trees left. Buildings give the only shade.');
  }
  const ghostAt = (x, side) => ({ ...M.size(plan.sp, year, M.soilEach(plan, plan.trees.length + 1, plan.goal)), x: Math.round(x), y: M.STRIPS[side], block: .5, tree: { id: 999, sp: plan.sp } });
  const spot = e => { const g = street.ground(e); return { ...g, side: g.y < 19 ? 0 : 1 }; };
  const cv = $('street');
  cv.addEventListener('pointerdown', e => {
    if (e.button) return;
    focus = null;
    const p = spot(e), t = near(p.x, p.side);
    drag = { t: t && Math.abs(p.y - M.STRIPS[p.side]) < 2.2 ? t : null, x: e.clientX, y: e.clientY, moved: false, before: JSON.stringify(plan) };
    if (drag.t && e.pointerType === 'mouse') cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', e => {
    const p = spot(e);
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
    if (drag?.t && drag.moved && e.pointerType === 'mouse') {
      const x = Math.round(Math.max(0, Math.min(M.LENGTH, p.x)));
      if (!near(x, p.side, 2, drag.t.id) && (x !== drag.t.x || p.side !== drag.t.side)) { drag.t.x = x; drag.t.side = p.side; drag.did = true; dirty = true; }
      ghost = null; return;
    }
    const t = near(p.x, p.side);
    active = t && Math.abs(p.y - M.STRIPS[p.side]) < 2.2 ? t.id : null;
    ghost = e.pointerType === 'mouse' && !active && plan.trees.length < most() && p.x >= 0 && p.x <= M.LENGTH && !near(p.x, p.side, 2.5) ? ghostAt(p.x, p.side) : null;
    dirty = true;
  });
  cv.addEventListener('pointerup', e => {
    const d = drag; drag = null;
    if (!d) return;
    if (d.did) { undo.push(d.before); touched = true; plan.mode = 'hand'; draw(); return say(`Moved. Shade in ${START + year}: ${pct(data[year])}.`); }
    if (d.moved) return;
    ghost = null;
    if (d.t) remove(d.t); else { const p = spot(e); plant(p.x, p.side); }
  });
  cv.addEventListener('pointercancel', () => { if (drag?.did) plan = JSON.parse(drag.before); drag = null; dirty = true; });
  cv.addEventListener('pointerleave', () => { ghost = active = null; dirty = true; });
  cv.addEventListener('blur', () => { focus = null; dirty = true; });
  cv.addEventListener('keydown', e => {
    const f = focus || { x: 40, side: 0 }, k = e.key;
    if (k === 'ArrowLeft') f.x--; else if (k === 'ArrowRight') f.x++;
    else if (k === 'ArrowUp') f.side = 0; else if (k === 'ArrowDown') f.side = 1;
    else if (k === 'Enter' || k === ' ') plant(f.x, f.side);
    else if (k === 'Delete' || k === 'Backspace') { const t = near(f.x, f.side); if (t) remove(t); }
    else return;
    e.preventDefault();
    f.x = Math.max(0, Math.min(M.LENGTH, f.x)); f.y = M.STRIPS[f.side]; focus = f; dirty = true;
    if (k.startsWith('Arrow')) { const t = near(f.x, f.side, 1); say(`${f.x} m, ${f.side ? 'near' : 'far'} sidewalk${t ? ', ' + M.SPECIES[t.sp].name : ''}`); }
  });

  /* ---- Controls ---- */
  const crown = (sp, dims, box) => {
    const c = document.createElement('canvas'), r = 2; c.width = box * r; c.height = box * r;
    const x = c.getContext('2d'), k = box * r / 24; x.scale(k, k);
    window.Street.tree(x, sp, 12, 22.5, dims); return c.toDataURL();
  };
  $('species').innerHTML = Object.entries(M.SPECIES).map(([k, s]) =>
    `<label><input type="radio" name="sp" id="sp-${k}" value="${k}"><img alt="" width="44" height="44" src="${crown(k, { d: 17, r: 8.5, rz: 9, zc: 20 }, 88)}"><span>${s.name}<small>up to ${s.d} m wide</small></span></label>`).join('');
  $('species').addEventListener('change', e => change(() => { plan.sp = e.target.value; }));
  $('city').innerHTML = Object.entries(M.CITIES).map(([k, c]) => `<option value="${k}">${c.name}</option>`).join('');
  for (const id of ['city', 'up', 'care', 'goal']) $(id).addEventListener('change', e => change(() => {
    plan[id] = id === 'up' || id === 'goal' ? +e.target.value : e.target.value;
    if (id === 'goal') { play(false); year = shown = plan.goal; }
  }));
  /* A slider drag is one undo step, however many values it passes through. */
  const slide = (id, fn) => {
    $(id).addEventListener('input', e => { held ??= JSON.stringify(plan); touched = true; say(''); fn(+e.target.value); });
    $(id).addEventListener('change', () => { if (held) undo.push(held); held = null; sync(); });
  };
  slide('budget', v => { plan.budget = v; replan(); });
  const setCount = n => {
    plan.mode = 'count';
    use(ready() ? mix.list[n - 1] : M.streetFor(plan, n, plan.sp, plan.goal)); draw();
    if (!ready()) startMix();
  };
  slide('count', setCount);
  for (const [id, k] of [['pTree', 'tree'], ['pSoil', 'soil']]) $(id).addEventListener('change', e => {
    const lo = +e.target.min, hi = +e.target.max, v = +e.target.value;
    if (!(v >= lo && v <= hi)) { e.target.value = plan.prices[k]; return say(`Enter a price from ${usd(lo)} to ${usd(hi)}.`); }
    change(() => { plan.prices[k] = v; });
  });
  $('most').addEventListener('click', () => change(() => { plan.mode = 'max'; }));
  const goBest = () => change(() => { plan.mode = 'best'; });
  $('best').addEventListener('click', goBest); $('show').addEventListener('click', goBest);
  $('mixChart').addEventListener('pointermove', e => { if (ready() && e.pointerType === 'mouse') mixChart(mixX(e.offsetX)); });
  $('mixChart').addEventListener('pointerleave', () => mixChart());
  $('mixChart').addEventListener('click', e => { if (ready()) { const n = mixX(e.offsetX); remember(); touched = true; setCount(n); } });

  $('compare').addEventListener('click', async () => {
    const btn = $('compare'), kinds = Object.keys(M.SPECIES), from = keyOf(plan), found = [];
    if (!most()) return say('This budget is too small to plant a tree at these prices.');
    btn.disabled = true;
    for (const [i, sp] of kinds.entries()) {
      say(`Checking ${plural(sp)}, ${i + 1} of ${kinds.length}.`);
      found.push([sp, await new Promise(done => work({ ...plan, sp }, done))]);
      if (keyOf(plan) !== from) { btn.disabled = false; return say('The plan changed, so the species check stopped.'); }
    }
    btn.disabled = false;
    found.sort((a, b) => b[1].best.shade - a[1].best.shade);
    change(() => { plan.sp = found[0][0]; plan.mode = 'best'; });
    say(`Best shade in ${START + plan.goal}: ` + found.map(([sp, m]) => `${M.SPECIES[sp].name} ${pct(m.best.shade)}`).join(', ') + '.');
  });

  $('hour').addEventListener('input', e => { hour = +e.target.value; numbers(); dirty = true; });
  $('year').addEventListener('input', e => { play(false); setYear(+e.target.value); shown = year; });
  $('play').addEventListener('click', () => play(!playing));
  const restore = p => { plan = p; year = shown = plan.goal; draw(); startMix(); };
  $('undo').addEventListener('click', () => { if (undo.length) { restore(JSON.parse(undo.pop())); say('Undone.'); } });
  $('reset').addEventListener('click', () => { remember(); plan = fresh(); play(false); year = shown = plan.goal; replan(); say('Back to the starting street. Undo brings yours back.'); });
  if (window.top === window && location.protocol !== 'file:') {
    $('copy').hidden = false;
    $('copy').addEventListener('click', async () => {
      const url = location.href.split('#')[0] + '#plan=' + pack(plan);
      try { await navigator.clipboard.writeText(url); say('Link copied. It opens this exact street.'); } catch { say('Copy this link: ' + url); }
    });
  }

  /* ---- One-page brief for a council, school or residents' group ---- */
  function brief() {
    const NAMES = ['North', 'Northeast', 'East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest'], way = d => NAMES[((plan.up + d) / 45) % 8];
    const alt = ready() && mix.max && !sameTrees(plan.trees, mix.max.trees) ? { ...plan, trees: mix.max.trees, soil: mix.max.soil } : null;
    const plans = [[`This plan`, plan, data], ...(alt ? [['As many trees as possible', alt, mix.line]] : [])];
    const row = (name, fn) => `<tr><th scope="row">${name}</th>${plans.map(([, p, d]) => `<td>${fn(p, d)}</td>`).join('')}</tr>`;
    const kinds = {}; for (const t of plan.trees) kinds[t.sp] = (kinds[t.sp] || 0) + 1;
    const side = s => plan.trees.filter(t => t.side === s).sort((a, b) => a.x - b.x).map(t => `${t.x} m`).join(', ') || 'none';
    street.draw({ sun: M.sun(M.CITIES[plan.city].lat, hour, plan.up), list: M.crowns(plan, plan.goal), walkers: [] });
    $('brief').innerHTML = `<h1>Street brief: ${usd(plan.budget)} of shade</h1>
      <p>${M.CITIES[plan.city].name}, 80 m street, ${$('up').selectedOptions[0].textContent.toLowerCase()}. ${$('care').selectedOptions[0].textContent}. Planted in ${START}, planned for ${START + plan.goal}.</p>
      <img alt="The planned street in ${START + plan.goal}" src="${cv.toDataURL()}">
      <h2>What the money buys</h2>
      <table><thead><tr><th></th>${plans.map(([n]) => `<th scope="col">${n}</th>`).join('')}</tr></thead><tbody>
      ${row('Trees', p => p.trees.length)}${row('Root room for each tree', p => room(p.soil))}
      ${[10, 25, 50].map(y => row(`Sidewalk shaded in ${START + y}`, (p, d) => pct(d[y]))).join('')}
      ${row(`Longest walk without shade, ${$('hourOut').textContent} in ${START + plan.goal}`, p => M.longestGap(p, plan.goal, hour) + ' m')}
      ${row('Rain the soil can hold', p => Math.round(M.stormDepth(p)) + ' mm')}
      ${row('Planting and early care', p => usd(M.costs(p, p.goal).planting))}${row('Root room', p => usd(M.costs(p, p.goal).soil))}
      ${plan.care === 'replant' ? row('Replacing dead trees', p => usd(M.costs(p, p.goal).replacing)) : ''}</tbody></table>
      <div class="cols"><div><h2>Where to plant</h2><p>Distances from the ${way(270).toLowerCase()} end.</p>
      <p><b>${way(0)} side:</b> ${side(0)}</p><p><b>${way(180)} side:</b> ${side(1)}</p></div>
      <div><h2>Species</h2><p>${Object.entries(kinds).map(([k, n]) => `${M.SPECIES[k].name}: ${n}`).join('<br>') || 'None'}</p></div></div>
      <small>Made with Root Room, a simulator for comparing options. Prices used: ${usd(plan.prices.tree)} per tree and ${usd(plan.prices.soil)} per m³ of root room. Tree sizes and growth are rounded estimates, and the rain figure assumes the street drains into the soil. Check species, utilities, drainage and costs with your city's tree team and an engineer before building.</small>`;
    dirty = true;
  }
  addEventListener('beforeprint', brief);
  $('print').addEventListener('click', () => window.print());

  /* ---- Lower sections, computed by the same model ---- */
  function pairs() {
    const budgets = [100000, 150000, 250000, 400000], rows = [], bar = (r, k) => `<p class="${k}"><i style="--w:${pct(r.shade)}"></i><span><b>${pct(r.shade)}</b> with ${trees(r.n)}</span></p>`;
    const next = () => {
      if (rows.length === budgets.length) return;
      const budget = budgets[rows.length];
      work({ ...fresh(), budget }, m => {
        rows.push(`<div class="pair"><h3>${usd(budget)}</h3>${bar(m.max, 'a')}${bar(m.best, 'b')}</div>`);
        $('pairs').innerHTML = rows.join(''); setTimeout(next, 30);
      });
    };
    next();
  }
  $('growth').innerHTML = Object.entries(M.SPECIES).map(([k, s]) => {
    const [a, b, c] = [10, 25, 50].map(y => M.size(k, y, 80).d);
    return `<div><svg viewBox="-7 -13.2 14 13.4" role="img" aria-label="${s.name} crown rings at 10, 25 and 50 years">${[[c, 2], [b, 1], [a, 0]].map(([d, i]) => `<circle cy="${-d / 2}" r="${d / 2}" fill="${s.color[i]}"/>`).join('')}</svg><b>${s.name}</b><span>${a.toFixed(0)} m at 10 years, ${b.toFixed(0)} m at 25, ${c.toFixed(0)} m at 50</span></div>`;
  }).join('');

  /* ---- Frame loop ---- */
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (playing) {
      shown = Math.min(M.SPAN, shown + dt * 6); dirty = true;
      if (Math.floor(shown) !== year) setYear(Math.floor(shown));
      if (shown >= M.SPAN) play(false);
    } else shown = year;
    if (!visible || (calm && !dirty)) return;
    if (!calm) for (const w of walkers) { w.x += w.v * dt; w.step += Math.abs(w.v) * dt * 5; if (w.x > 86) w.x = -6; if (w.x < -6) w.x = 86; }
    dirty = false;
    street.draw({ sun: M.sun(M.CITIES[plan.city].lat, hour, plan.up), list: M.crowns(plan, shown), ghost, focus, active: active ?? drag?.t?.id, walkers });
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; dirty = true; }).observe(cv);
  const ro = new ResizeObserver(() => { street.fit(); mixChart(); chart(); dirty = true; }); ro.observe($('view')); ro.observe($('chart'));
  street.fit();
  if (plan.trees.length) { draw(); startMix(); } else replan();
  setTimeout(pairs, 900);
  requestAnimationFrame(frame);
}
