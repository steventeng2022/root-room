// Does "fewer trees, more root room" hold at other prices, in other cities and on other streets?
// Run with: node tools/sweep.js       (or give one street direction: node tools/sweep.js 90)
const M = require('../js/model.js');
const only = process.argv[2], pct = v => (v * 100).toFixed(0) + '%';
for (const up of only ? [+only] : [0, 45, 90, 135]) {
  const gains = [];
  for (const [tree, soil] of [[3500, 565], [3500, 900], [3500, 1308], [1500, 565], [1500, 1308], [5000, 1308]])
    for (const [city, budget] of [['phoenix', 1e5], ['phoenix', 1.5e5], ['phoenix', 2.5e5], ['lagos', 1.5e5], ['london', 1.5e5], ['delhi', 1.5e5]]) {
      const plan = { city, up, care: 'all', budget, prices: { tree, soil }, trees: [] }, most = M.mostTrees(plan, 25);
      const all = Array.from({ length: most }, (_, i) => M.streetFor(plan, i + 1, 'plane', 25));
      const best = all.reduce((a, b) => b.shade > a.shade ? b : a), max = all[most - 1];
      gains.push((best.shade - max.shade) * 100);
      console.log(`direction ${up}, $${tree}/tree, $${soil}/m3, ${city}, $${budget}: ${most} trees ${pct(max.shade)}, best ${best.n} trees with ${best.soil.toFixed(0)} m3 ${pct(best.shade)}`);
    }
  gains.sort((a, b) => a - b);
  console.log(`DIRECTION ${up}: best mix ahead by 2 points or more in ${gains.filter(g => g >= 2).length} of ${gains.length}, by 5 or more in ${gains.filter(g => g >= 5).length}. Smallest gain ${gains[0].toFixed(1)}, middle ${gains[gains.length >> 1].toFixed(1)}, largest ${gains.at(-1).toFixed(1)} points.`);
}
