// Run with: node --test
const test = require('node:test'), assert = require('node:assert/strict');
const M = require('../js/model.js');
const plan = (o = {}) => ({ city: 'phoenix', up: 0, soil: 30, care: 'all',
  trees: [6, 9, 30, 33, 60, 66].map((x, i) => ({ id: i + 1, x, side: i % 2, sp: 'plane' })), ...o });
const near = (a, b, e) => assert.ok(Math.abs(a - b) < e, `${a} is not within ${e} of ${b}`);

test('noon sun height is 90 - |latitude - declination|', () => {
  near(M.sun(33.4, 12, 0).alt * 180 / Math.PI, 90 - (33.4 - 21.5), 0.4);
  near(M.sun(-37.8, 12, 0).alt * 180 / Math.PI, 90 - (37.8 - 21.3), 0.4);
});
test('sun is east in the morning, west in the afternoon, north at noon in Melbourne', () => {
  assert.ok(M.sun(33.4, 8, 0).x > 0 && M.sun(33.4, 16, 0).x < 0);
  assert.ok(M.sun(33.4, 12, 0).y > 0 && M.sun(-37.8, 12, 0).y < 0);
});
test('ray test agrees with the shadow ellipse the renderer draws', () => {
  const c = { x: 40, y: 13, ...M.size('plane', 30, 80) }, s = M.sun(33.4, 16, 0);
  const f = Math.hypot(s.x, s.y), ux = -s.x / f, uy = -s.y / f, t = f / s.z;
  const cx = c.x + ux * c.zc * t, cy = c.y + uy * c.zc * t, long = Math.hypot(c.r, c.rz * t);
  for (let a = 0; a < 6.28; a += 0.3) for (const [k, want] of [[0.98, true], [1.02, false]]) {
    const p = Math.cos(a) * long * k, q = Math.sin(a) * c.r * k;
    assert.equal(M.hitsCrown(cx + ux * p - uy * q, cy + uy * p + ux * q, s, c), want);
  }
});
test('soil limits the crown', () => {
  assert.ok(M.size('plane', 50, 3).d < 2.6);
  near(M.size('plane', 500, 1000).d, 18, 0.01);
});
test('shade grows with age and stays between 0 and 1', () => {
  const c = M.curve(plan());
  assert.equal(c.length, 51);
  assert.ok(c.every(v => v >= 0 && v <= 1) && c[50] > c[25] && c[25] > c[0]);
});
test('about 4% of trees die each year, and replanting keeps every spot filled', () => {
  let alive = 0;
  for (let i = 1; i <= 4000; i++) { alive += M.ageAt(i, 20, 'lose') !== null; assert.notEqual(M.ageAt(i, 20, 'replant'), null); }
  near(alive / 4000, 0.96 ** 20, 0.03);
});
test('optimiser keeps the same trees and improves a clumped plan', () => {
  const p = plan(), q = { ...p, trees: M.optimise(p, 25) };
  assert.deepEqual(q.trees.map(t => t.id).sort(), p.trees.map(t => t.id).sort());
  assert.ok(M.shade(q, 25) > M.shade(p, 25));
});
