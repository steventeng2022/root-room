{
  const M = window.Model, $ = id => document.getElementById(id), START = 2027, KEY = 'slow-shade-1';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T = (id, x, side, sp) => ({ id, x, side, sp });
  const fresh = () => ({
    city: 'phoenix', up: 0, soil: 30, care: 'all',
    trees: [5, 12, 30, 37, 44, 66].map((x, i) => T(i + 1, x, 0, 'plane')).concat([20, 28, 58, 72].map((x, i) => T(i + 7, x, 1, 'plane')))
  });

  /* Saved plans and shared links are untrusted, so every field is checked. */
  function clean(o) {
    const p = fresh();
    if (!o || typeof o !== 'object') return null;
    if (Object.hasOwn(M.CITIES, o.city)) p.city = o.city;
    if ([0, 45, 90, 135].includes(o.up)) p.up = o.up;
    if (['all', 'lose', 'replant'].includes(o.care)) p.care = o.care;
    if (o.soil >= 2 && o.soil <= 100) p.soil = Math.round(o.soil);
    if (Array.isArray(o.trees)) p.trees = o.trees.slice(0, 40)
      .filter(t => t && Object.hasOwn(M.SPECIES, t.sp) && t.x >= 0 && t.x <= M.LENGTH && (t.side === 0 || t.side === 1))
      .map((t, i) => T(i + 1, Math.round(t.x), t.side, t.sp));
    return p;
  }
  const pack = p => [p.city, p.up, p.soil, p.care, p.trees.map(t => [t.x, t.side, t.sp].join('.')).join('_')].join('~');
  function unpack(s) {
    const [city, up, soil, care, trees = ''] = s.split('~');
    return clean({ city, up: +up, soil: +soil, care, trees: trees.split('_').filter(Boolean).map(t => { const [x, side, sp] = t.split('.'); return { x: +x, side: +side, sp }; }) });
  }

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage may be blocked */ }
  const shared = location.hash.startsWith('#plan=') ? unpack(decodeURIComponent(location.hash.slice(6))) : null;
  let plan = shared || clean(saved?.plan) || fresh();
  let year = 25, shown = 25, hour = 15, species = 'plane', data = [], pinned = null, undo = [];
  let ghost = null, active = null, focus = null, drag = null, playing = false, visible = true, dirty = true, last = 0;
  let planted = !!saved?.planted;
  if (saved?.age >= 1 && saved.age <= 110) $('age').value = Math.round(saved.age);

  const street = new window.Street($('street'));
  const walkers = [[8, 11.6, 1.1], [47, 11, -.9], [70, 11.8, 1], [22, 26.6, -1], [55, 27.2, 1.2], [38, 26.9, .85]]
    .map(([x, y, v]) => ({ x, y, v, step: x }));

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ plan, planted, age: +$('age').value })); } catch { /* fine */ } };
  const say = t => { $('status').textContent = t; };
  const named = sp => sp === 'plane' ? 'London plane' : M.SPECIES[sp].name.toLowerCase();
  const pct = v => Math.round(v * 100) + '%';
  const trees = n => n + (n === 1 ? ' tree' : ' trees');

  function change(fn) {
    undo.push(JSON.stringify(plan)); if (undo.length > 60) undo.shift();
    fn(); say(''); refresh();
  }
  function refresh() {
    data = M.curve(plan); save(); syncControls(); numbers(); chart(); dirty = true;
  }
  function syncControls() {
    $('city').value = plan.city; $('up').value = plan.up; $('care').value = plan.care; $('soil').value = plan.soil;
    $('soilOut').textContent = plan.soil + ' m³';
    $('undo').disabled = !undo.length; $('clear').disabled = $('better').disabled = !plan.trees.length;
  }
  function numbers() {
    $('hYear').textContent = 'In ' + (START + year); $('hPct').textContent = pct(data[year]);
    const age = +$('age').value;
    $('ageLine').textContent = age >= 1 && age <= 110 ? `so I'll be ${age + START + year - new Date().getFullYear()}.` : 'so I’ll see it one day.';
    const clock = String(Math.floor(hour)).padStart(2, '0') + ':' + String(hour % 1 * 60).padStart(2, '0');
    $('hourOut').textContent = clock;
    $('fGap').textContent = M.longestGap(plan, year, hour) + ' m';
    $('fGapText').textContent = 'longest walk without shade at ' + clock;
    const half = data.findIndex(v => v >= .5);
    $('fHalf').textContent = half < 0 ? 'Not by ' + (START + M.SPAN) : START + half;
    $('fHalfText').textContent = half < 0 ? 'does shade reach half the sidewalk' : 'first summer with half the sidewalk shaded';
    const alive = M.crowns(plan, year).length;
    $('fCount').textContent = alive; $('fCountText').textContent = (alive === 1 ? 'tree' : 'trees') + ' standing, of ' + plan.trees.length + ' planted';
    $('year').value = year; $('year').setAttribute('aria-valuetext', `${START + year}, ${pct(data[year])} shaded`);
  }

  /* The timeline is the result: shade over 50 years, lined up with the slider under it. */
  function chart() {
    const svg = $('chart'), w = svg.clientWidth, h = 132, p = 13, base = h - 22, top = 20;
    if (!w) return;
    const X = y => p + (w - 2 * p) * y / M.SPAN, Y = v => base - (base - top) * v / .8;
    const line = d => d.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(Math.min(v, .8)).toFixed(1)}`).join('');
    const v = data[year], right = year > 38, step = w < 460 ? 25 : 10;
    let s = `<path d="${line(data)}L${X(50)} ${base}L${X(0)} ${base}Z" fill="#4443b0"/>`;
    s += `<path d="M${p} ${Y(.5)}H${w - p}" stroke="#1c1a4a" stroke-dasharray="2 5"/><text x="${p}" y="${Y(.5) - 5}">Half shaded</text>`;
    if (pinned) s += `<path d="${line(pinned)}" fill="none" stroke="#e0322b" stroke-width="3"/>`;
    for (let y = 0; y <= 50; y += step) s += `<text x="${X(y)}" y="${h - 5}" text-anchor="${y ? y === 50 ? 'end' : 'middle' : 'start'}">${START + y}</text>`;
    s += `<path d="M${X(year)} ${top - 6}V${base}" stroke="#1c1a4a" stroke-width="2"/><circle cx="${X(year)}" cy="${Y(Math.min(v, .8))}" r="6" fill="#ffd02e" stroke="#1c1a4a" stroke-width="3"/>`;
    s += `<text class="now" x="${X(year) + (right ? -8 : 8)}" y="14" text-anchor="${right ? 'end' : 'start'}">${pct(v)} in ${START + year}${pinned ? `, was ${pct(pinned[year])}` : ''}</text>`;
    svg.innerHTML = `<style>text{font:14px Overpass,sans-serif;fill:#1c1a4a}.now{font-weight:800;font-size:17px}</style>` + s;
  }

  function setYear(y) { year = Math.max(0, Math.min(M.SPAN, y)); numbers(); chart(); dirty = true; }
  function play(on) {
    playing = on; $('play').textContent = on ? 'Pause' : 'Grow';
    if (on && year >= M.SPAN) { shown = 0; setYear(0); }
    shown = year;
  }

  /* ---- Planting ---- */
  const near = (x, side, r = 1.6, skip) => plan.trees.find(t => t.id !== skip && t.side === side && Math.abs(t.x - x) < r);
  function plant(x, side) {
    x = Math.round(x);
    if (x < 0 || x > M.LENGTH) return;
    if (plan.trees.length >= 40) return say('That is 40 trees, the most this street can hold. Remove one first.');
    if (near(x, side, 2)) return say('Too close to the next tree. Leave at least 2 m.');
    const before = data[year];
    planted = true;
    change(() => plan.trees.push(T(Math.max(0, ...plan.trees.map(t => t.id)) + 1, x, side, species)));
    say(`Planted a ${named(species)} in ${START}. Shade in ${START + year}: ${pct(before)} to ${pct(data[year])}.`);
  }
  function remove(t) {
    change(() => { plan.trees = plan.trees.filter(o => o !== t); });
    active = null; say(`Removed a ${named(t.sp)}.`);
  }
  const ghostAt = (x, side) => ({ ...M.size(species, year, plan.soil), x: Math.round(x), y: M.STRIPS[side], block: .5, tree: { id: 999, sp: species } });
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
    ghost = e.pointerType === 'mouse' && !active && p.x >= 0 && p.x <= M.LENGTH && !near(p.x, p.side, 2.5) ? ghostAt(p.x, p.side) : null;
    dirty = true;
  });
  cv.addEventListener('pointerup', e => {
    const d = drag; drag = null;
    if (!d) return;
    if (d.did) { undo.push(d.before); refresh(); return say(`Moved. Shade in ${START + year}: ${pct(data[year])}.`); }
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
    `<label><input type="radio" name="sp" id="sp-${k}" value="${k}"${k === species ? ' checked' : ''}><img alt="" width="44" height="44" src="${crown(k, { d: 17, r: 8.5, rz: 9, zc: 20 }, 88)}"><span>${s.name}<small>up to ${s.d} m wide</small></span></label>`).join('');
  $('species').addEventListener('change', e => { species = e.target.value; });
  $('city').innerHTML = Object.entries(M.CITIES).map(([k, c]) => `<option value="${k}">${c.name}</option>`).join('');
  for (const id of ['city', 'up', 'care']) $(id).addEventListener('change', e => change(() => { plan[id] = id === 'up' ? +e.target.value : e.target.value; }));
  let soilFrom = null;
  $('soil').addEventListener('input', e => { soilFrom ??= JSON.stringify(plan); plan.soil = +e.target.value; say(''); refresh(); });
  $('soil').addEventListener('change', () => { if (soilFrom) undo.push(soilFrom); soilFrom = null; syncControls(); });
  $('hour').addEventListener('input', e => { hour = +e.target.value; numbers(); dirty = true; });
  $('year').addEventListener('input', e => { play(false); setYear(+e.target.value); shown = year; });
  $('age').addEventListener('input', () => { numbers(); save(); });
  $('play').addEventListener('click', () => play(!playing));
  $('undo').addEventListener('click', () => { if (undo.length) { plan = JSON.parse(undo.pop()); refresh(); say('Undone.'); } });
  $('clear').addEventListener('click', () => { change(() => { plan.trees = []; }); say('Street cleared. Buildings give the only shade left.'); });
  $('reset').addEventListener('click', () => { change(() => { plan = fresh(); }); say('Back to the starting street. Undo brings yours back.'); });
  $('better').addEventListener('click', () => {
    const next = { ...plan, trees: M.optimise(plan, year) }, was = data[year], now = M.shade(next, year);
    if (now <= was + .002) return say(`The planner couldn't beat these spots for ${START + year}.`);
    change(() => { plan = next; });
    say(`Same ${trees(plan.trees.length)}, better places. Shade in ${START + year}: ${pct(was)} to ${pct(now)}.`);
  });
  $('pin').addEventListener('click', () => {
    pinned = pinned ? null : [...data];
    $('pin').setAttribute('aria-pressed', !!pinned); $('pin').textContent = pinned ? 'Remove kept curve' : 'Keep curve to compare';
    chart(); say(pinned ? 'Kept as the red line. Change the street and compare.' : '');
  });
  if (window.top === window && location.protocol !== 'file:') {
    $('copy').hidden = false;
    $('copy').addEventListener('click', async () => {
      const url = location.href.split('#')[0] + '#plan=' + pack(plan);
      try { await navigator.clipboard.writeText(url); say('Link copied. It opens this exact street.'); } catch { say('Copy this link: ' + url); }
    });
  }

  /* ---- Lower sections, computed by the same model ---- */
  $('soilBars').innerHTML = [[3, 'Small pit, 3 m³ each'], [12, 'Long pit, 12 m³ each'], [30, 'Shared trench, 30 m³ each'], [80, 'Open ground, 80 m³ each']]
    .map(([soil, name]) => { const v = pct(M.shade({ ...fresh(), soil }, 25)); return `<div><span>${name}</span><b>${v}</b><i style="--w:${v}"></i></div>`; }).join('');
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
    street.draw({ sun: M.sun(M.CITIES[plan.city].lat, hour, plan.up), list: M.crowns(plan, shown), ghost, focus, active: active ?? drag?.t?.id, walkers,
      tip: !planted && !ghost && !near(21, 0, 2) ? [21, M.STRIPS[0], 'Plant on the brown strip'] : null });
  }
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; dirty = true; }); io.observe(cv);
  const ro = new ResizeObserver(() => { street.fit(); chart(); dirty = true; }); ro.observe($('view')); ro.observe($('chart'));
  street.fit(); refresh(); requestAnimationFrame(frame);
}
