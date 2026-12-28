# Slow Shade

Plant a street, then scrub through 50 summers to see when the shade arrives.

**Live site:** https://slow-shade.steventeng2022.workers.dev/ (Cloudflare), with a mirror at https://steventeng2022.github.io/slow-shade/

Made for [CrackleHacks 2026](https://cracklehacks.devpost.com/). Theme: plants.

## The idea

Cities plant trees to cool hot streets, but a new street tree gives almost no shade for years. Slow Shade makes that wait visible. You choose species, spots and soil, then watch how much of the sidewalk is shaded each year, and how old you will be when it happens.

The main finding: with the same ten trees in the same spots, shade after 25 years goes from about 21% of the sidewalk in small 3 m³ pits to about 60% with 80 m³ of soil each. Soil matters more than waiting.

## How to use it

1. **Pick a tree.** Big crowns give more shade, but some species take longer to get there.
2. **Plant it.** Click or tap the brown strip on either side of the road. Click a trunk to remove a tree, or drag it with a mouse to move it.
3. **Watch the shade arrive.** Press **Grow**, or drag the slider to any year. Walkers are red in the sun and white in the shade.
4. **Try to get more shade.** Change the soil, city, street direction or tree losses, or press **Find better spots**. **Keep curve to compare** leaves a red line on the chart to measure your next change against.

With a keyboard: focus the street, move with the arrow keys, press Enter to plant and Delete to remove.

## Run it

Open `index.html` in a browser. There is no build step and nothing to install.

Run the model's tests (needs Node 18 or later):

    node --test

Every push to `main` redeploys both the Cloudflare site and the GitHub Pages mirror. `wrangler.jsonc` and `.assetsignore` tell Cloudflare what to publish.

## How it works

| File | Job |
| --- | --- |
| `js/model.js` | Sun position, tree growth, ray-traced shade and the planner. No page code. |
| `js/render.js` | Draws the street on a canvas. |
| `js/app.js` | Planting, controls, the timeline, saving and sharing. |
| `test/model.test.js` | Tests for the model. |

- **Sun:** height and direction from latitude, a mid-summer date and the solar hour.
- **Growth:** a Chapman-Richards curve per species, with the final crown capped by soil volume.
- **Shade:** 320 sidewalk points each send a ray toward the sun, hourly from 10:00 to 16:00. Buildings are boxes and crowns are ellipsoids that let some light through.
- **Find better spots:** a greedy search over 158 positions per tree, weighted toward stretches that are still sunny.

## Limits

Species sizes and growth rates are rounded, illustrative values, not survey data. The model skips water, pests, pruning, cloud and air temperature, and does not check whether a species suits a city's climate.

## Sources and credits

- Soil per area of crown: [ASLA, Urban Design and Tree Planting Spaces](https://www.asla.org/2016/01/05/urban-design-and-tree-planting-spaces/)
- Street tree survival: [Roman and Scatena, 2011](https://earth.sas.upenn.edu/content/street-tree-survival-rates-meta-analysis-previous-studies-and-application-field-survey)
- Shaded surface temperatures: [US EPA](https://19january2021snapshot.epa.gov/heatislands/using-trees-and-vegetation-reduce-heat-islands_.html)
- Typeface: [Overpass](https://fonts.google.com/specimen/Overpass), SIL Open Font License
- Built with help from Claude Code (Anthropic)

Technologies: HTML, CSS, JavaScript, Canvas 2D, SVG, Node's test runner.
