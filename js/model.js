/* Slow Shade: the model. No DOM in here, so Node can test it.
   Units are metres, years and solar hours. x runs along the street,
   y runs across it (0 = back of the block, growing toward the viewer), z is up. */
(function (root) {
  const RAD = Math.PI / 180;
  const LENGTH = 80;
  const STRIPS = [13.3, 24.7];                 // where trees can be planted
  const WALK_ROWS = [10.65, 11.95, 26.05, 27.35]; // two sample rows per sidewalk
  const HOURS = [10, 11, 12, 13, 14, 15, 16];
  const SPAN = 50;

  // Mature size and growth rates are rounded, illustrative values.
  // k = how fast it approaches full size, block = share of sunlight the crown stops.
  const SPECIES = {
    plane:  { name: 'London plane',  h: 24, d: 18, k: 0.055, block: 0.88, color: ['#1f7a45', '#3fa65a', '#8fd06a'] },
    oak:    { name: 'Live oak',      h: 15, d: 20, k: 0.036, block: 0.92, color: ['#1c5f43', '#2f8457', '#6db56b'] },
    locust: { name: 'Honey locust',  h: 17, d: 12, k: 0.070, block: 0.62, color: ['#5d9a2c', '#8cc23f', '#cbe36b'] },
    ginkgo: { name: 'Ginkgo',        h: 18, d: 10, k: 0.032, block: 0.80, color: ['#4b8f3a', '#79b648', '#c2dd62'] },
    birch:  { name: 'Silver birch',  h: 16, d: 8,  k: 0.080, block: 0.65, color: ['#2f8f68', '#5cba86', '#a9e0a4'] },
    myrtle: { name: 'Crape myrtle',  h: 6,  d: 5,  k: 0.110, block: 0.72, color: ['#b3266e', '#e2508f', '#ff9dc0'] }
  };

  const CITIES = {
    phoenix:   { name: 'Phoenix',   lat: 33.4 },
    delhi:     { name: 'Delhi',     lat: 28.6 },
    shanghai:  { name: 'Shanghai',  lat: 31.2 },
    lagos:     { name: 'Lagos',     lat: 6.5 },
    athens:    { name: 'Athens',    lat: 38.0 },
    london:    { name: 'London',    lat: 51.5 },
    saopaulo:  { name: 'São Paulo', lat: -23.6 },
    melbourne: { name: 'Melbourne', lat: -37.8 }
  };

  const box = (x0, x1, y0, y1, h) => ({ x0, x1, y0, y1, h });
  const BUILDINGS = [
    box(-24, -4, 3, 10, 6), box(-4, 9, 3, 10, 8.5), box(9, 20, 3, 10, 5), box(20, 40, 3, 10, 7),
    box(40, 52, 3, 10, 5.5), box(52, 63, 3, 10, 9), box(63, 78, 3, 10, 6), box(78, 104, 3, 10, 7.5),
    box(-24, 12, 28, 38, 6), box(12, 30, 28, 38, 4.5), box(30, 46, 28, 38, 7), box(52, 70, 28, 38, 5), box(70, 104, 28, 38, 6.5)
  ];

  /* Solar position from latitude, day and solar time, turned into a unit vector
     toward the sun. `up` is the compass bearing of the top of the picture. */
  function sun(lat, hour, up) {
    const day = lat >= 0 ? 196 : 15;           // 15 July, or 15 January down south
    const dec = 23.44 * RAD * Math.sin(2 * Math.PI * (284 + day) / 365);
    const h = 15 * (hour - 12) * RAD, p = lat * RAD;
    const sinAlt = Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(h);
    const alt = Math.asin(sinAlt);
    const az = Math.atan2(-Math.cos(dec) * Math.sin(h),
      Math.cos(p) * Math.sin(dec) - Math.sin(p) * Math.cos(dec) * Math.cos(h));
    const a = az - up * RAD;
    return { alt, az, x: Math.sin(a) * Math.cos(alt), y: -Math.cos(a) * Math.cos(alt), z: sinAlt };
  }

  /* Crown a street tree can support: about 2 cubic feet of soil
     per square foot of crown, which is 0.61 m3 per m2. */
  const soilCrown = soil => 2 * Math.sqrt(soil / 0.61 / Math.PI);

  /* Chapman-Richards growth curve toward a mature size limited by soil. */
  function size(species, age, soil) {
    const s = SPECIES[species];
    const d = Math.min(s.d, soilCrown(soil));
    const h = Math.max(3.2, s.h * Math.sqrt(d / s.d));
    const g = Math.pow(1 - Math.exp(-s.k * Math.max(0, age)), 1.3);
    const D = Math.min(1.2, d) + (d - Math.min(1.2, d)) * g, H = 3 + (h - 3) * g;
    const base = Math.min(2.6, H * 0.42);      // crowns are pruned up over a sidewalk
    return { d: D, h: H, base, r: D / 2, rz: (H - base) / 2, zc: (H + base) / 2 };
  }

  function random(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Age of a tree in a given year, or null once it is dead.
     care: 'all' = every tree lives, 'lose' = 4% die a year, 'replant' = 4% die and are replaced. */
  function ageAt(id, year, care) {
    if (care === 'all') return year;
    const rnd = random(id * 7919 + 17);
    let born = 0;
    for (;;) {
      const life = Math.max(1, Math.ceil(Math.log(1 - rnd()) / Math.log(0.96)));
      if (year < born + life) return year - born;
      if (care === 'lose') return null;
      born += life;
    }
  }

  function crowns(plan, year) {
    const out = [];
    for (const t of plan.trees) {
      const age = ageAt(t.id, year, plan.care);
      if (age === null) continue;
      out.push({ ...size(t.sp, age, plan.soil), x: t.x, y: STRIPS[t.side], block: SPECIES[t.sp].block, tree: t });
    }
    return out;
  }

  /* Does the ray from ground point (px, py) toward the sun pass through this crown? */
  function hitsCrown(px, py, s, c) {
    const ox = (px - c.x) / c.r, oy = (py - c.y) / c.r, oz = -c.zc / c.rz;
    const dx = s.x / c.r, dy = s.y / c.r, dz = s.z / c.rz;
    const b = ox * dx + oy * dy + oz * dz;
    return b * b > (dx * dx + dy * dy + dz * dz) * (ox * ox + oy * oy + oz * oz - 1);
  }

  function hitsBox(px, py, s, b) {
    let lo = 0, hi = b.h / s.z;
    for (const [p, d, a, z] of [[px, s.x, b.x0, b.x1], [py, s.y, b.y0, b.y1]]) {
      if (Math.abs(d) < 1e-9) { if (p < a || p > z) return false; continue; }
      const t0 = (a - p) / d, t1 = (z - p) / d;
      lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
    }
    return lo < hi;
  }

  /* Share of direct sun reaching a point: 1 = full sun, 0 = full shade. */
  function light(px, py, s, list) {
    for (const b of BUILDINGS) if (hitsBox(px, py, s, b)) return 0;
    let l = 1;
    for (const c of list) if (hitsCrown(px, py, s, c)) l *= 1 - c.block;
    return l;
  }

  const CELLS = [];
  for (const y of WALK_ROWS) for (let x = 0.5; x < LENGTH; x++) CELLS.push([x, y]);

  /* Sun left on every cell at every hour once the buildings have cast their shadows. */
  const bareCache = new Map();
  function bare(plan) {
    const key = plan.city + plan.up;
    if (!bareCache.has(key)) {
      const suns = HOURS.map(h => sun(CITIES[plan.city].lat, h, plan.up));
      const lit = new Float32Array(CELLS.length * suns.length);
      let i = 0;
      for (const s of suns) for (const [x, y] of CELLS) lit[i++] = light(x, y, s, []);
      bareCache.set(key, { suns, lit });
    }
    return bareCache.get(key);
  }

  /* Average shade on both sidewalks, 10:00 to 16:00, as a share from 0 to 1. */
  function shade(plan, year) {
    const { suns, lit } = bare(plan), list = crowns(plan, year);
    let sum = 0, i = 0;
    for (const s of suns) for (const [x, y] of CELLS) {
      let l = lit[i++];
      if (l) for (const c of list) if (hitsCrown(x, y, s, c)) l *= 1 - c.block;
      sum += l;
    }
    return 1 - sum / lit.length;
  }

  function curve(plan) {
    const out = [];
    for (let y = 0; y <= SPAN; y++) out.push(shade(plan, y));
    return out;
  }

  /* Longest stretch of either sidewalk, in metres, that is mostly in sun. */
  function longestGap(plan, year, hour) {
    const s = sun(CITIES[plan.city].lat, hour, plan.up), list = crowns(plan, year);
    let best = 0;
    for (const y of [11.3, 26.7]) {
      let run = 0;
      for (let x = 0.5; x < LENGTH; x++) {
        run = light(x, y, s, list) > 0.5 ? run + 1 : 0;
        best = Math.max(best, run);
      }
    }
    return best;
  }

  /* Greedy placement: biggest crowns first, each into the slot that removes the
     most sunlight. Spots that are sunny all day count for more, so the planner
     doesn't pile every tree onto one sidewalk and leave the other bare. */
  function place(plan, year, power) {
    const { suns, lit } = bare(plan), left = Float32Array.from(lit), hits = {};
    const slots = [];
    for (const side of [0, 1]) for (let x = 1; x < LENGTH; x++) slots.push({ x, side });
    const at = Math.max(5, year);
    const sized = plan.trees.map(t => ({ t, z: size(t.sp, at, plan.soil) })).sort((a, b) => b.z.d - a.z.d);
    const placed = [], n0 = CELLS.length;
    for (const { t, z } of sized) {
      const sunny = new Float32Array(n0);
      left.forEach((l, i) => { sunny[i % n0] += l / suns.length; });
      hits[t.sp] ??= slots.map(o => {
        const c = { ...z, x: o.x, y: STRIPS[o.side] }, list = [];
        let i = 0;
        for (const s of suns) for (const [x, y] of CELLS) { if (lit[i] && hitsCrown(x, y, s, c)) list.push(i); i++; }
        return list;
      });
      for (let gap = Math.min(5, z.d * 0.7 + 2); ; gap /= 2) {
        let best = -1, gain = -1;
        slots.forEach((o, n) => {
          if (placed.some(p => p.side === o.side && Math.abs(p.x - o.x) < gap)) return;
          let g = 0;
          for (const i of hits[t.sp][n]) g += left[i] * sunny[i % n0] ** power;
          if (g > gain) { gain = g; best = n; }
        });
        if (best < 0) { if (gap < 0.5) return plan.trees; continue; }
        for (const i of hits[t.sp][best]) left[i] *= 1 - SPECIES[t.sp].block;
        placed.push({ ...t, ...slots[best] });
        break;
      }
    }
    return placed;
  }

  /* Balanced layout if it beats the current one, otherwise the layout with the most shade overall. */
  function optimise(plan, year) {
    const even = place(plan, year, 2);
    return shade({ ...plan, trees: even }, year) > shade(plan, year) + 0.002 ? even : place(plan, year, 0);
  }

  const api = { LENGTH, STRIPS, SPAN, HOURS, SPECIES, CITIES, BUILDINGS, sun, soilCrown, size, random, ageAt, crowns, hitsCrown, hitsBox, light, shade, curve, longestGap, optimise };
  if (typeof module !== 'undefined') module.exports = api; else root.Model = api;
})(typeof self !== 'undefined' ? self : this);
