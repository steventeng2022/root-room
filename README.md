# Root Room

More street trees, or more room for their roots? Set a budget and see which one shades the sidewalk.

**Live site:** https://steventeng2022.github.io/root-room/

**Project report:** [8-page PDF](https://steventeng2022.github.io/root-room/docs/root-room-report.pdf)

Made for [UrbanForge 2026](https://urbanforge.devpost.com/). It extends [Slow Shade](https://github.com/steventeng2022/slow-shade), our street shade simulator.

## The idea

Cities often measure tree planting by counting trees. But a tree squeezed into a small pit stays small, so a street full of them may never give much shade. Root Room fixes the budget and lets you trade tree count against soil.

On an east to west street in Phoenix, $150,000 can buy 40 trees that shade 26% of the sidewalk after 25 years, or 12 trees with 12 m³ of soil each that shade 40%.

**It depends on the street.** Across 144 tests of prices, budgets, cities and directions, the best mix was typically 9 points ahead of "as many trees as possible" on east to west streets, but only 1 to 3 points ahead on the others.

## How to use it

1. **Set the budget.** You can change the prices to match your city.
2. **Trade trees for root room.** Every point on the line costs the same. Press **Best mix for shade** to jump to the top.
3. **Pick a tree**, or let it compare all six species.
4. **Press Grow** to watch 50 years of shade arrive.
5. **Test the plan** in other cities, on other street directions, or with trees dying. Then print a one-page brief.

You can also plant by hand: click the brown strip to add a tree, click a trunk to remove it, or drag it with a mouse. With a keyboard, focus the street, move with the arrow keys, press Enter to plant and Delete to remove.

## Run it

Open `index.html` in a browser. There is no build step and nothing to install.

    node --test            # model tests, needs Node 18 or later
    node tools/sweep.js    # the 144 tests behind the finding, takes about a minute

## How it works

| File | Job |
| --- | --- |
| `js/model.js` | Sun, growth, ray-traced shade, costs, storm water and the planner. No page code. |
| `js/render.js` | Draws the street on a canvas. |
| `js/app.js` | Controls, charts, saving, sharing and the printed brief. |
| `test/model.test.js` | Tests for the model. |
| `tools/sweep.js` | Checks the finding at other prices, budgets, cities and directions. |

- **Shade:** 320 sidewalk points each send a ray toward the sun, hourly from 10:00 to 16:00.
- **Growth:** a Chapman-Richards curve per species, with the final crown capped by soil volume.
- **Budget:** each tree has a 2 m³ pit. Money left after planting buys more soil, shared equally.
- **Planner:** for every affordable number of trees, a greedy search over 158 positions per tree, then one more move for each tree. It tries three ways to balance the sidewalks.
- **Losses:** shade is averaged over 12 possible futures.
- **Rain:** soil volume × 0.19, spread over the 18 m wide street.

## New since Slow Shade

Budgets and prices, the trees-or-soil trade-off, a faster planner that runs live, species comparison, shade for each sidewalk, storm water, averaged tree losses, the printed brief and the test sweep.

## Limits

Species sizes and growth rates are rounded, illustrative values. The $900 per m³ soil price is a planning assumption, because real prices vary widely. The model skips watering, pests, pruning, cloud and air temperature, and doesn't check whether a species suits a climate. It plans one species at a time, though real streets should mix them. The rain figure assumes the street drains into soil that starts out drained.

## Sources and credits

- Soil per area of crown: [ASLA](https://www.asla.org/2016/01/05/urban-design-and-tree-planting-spaces/)
- Tree planting and care costs: [City of San Francisco, 2013](https://default.sfplanning.org/plans-and-programs/planning-for-the-city/urban-forest-plan/UFP_Financing_Study_Exec_Sum_131216.pdf)
- Soil cell costs: [Kestrel Design Group](https://www.deeproot.com/silvapdfs/resources/articles/LifecycleCostAnalysis.pdf), hosted by a company that sells them
- Soil water storage: [Minnesota Stormwater Manual](https://stormwater.pca.state.mn.us/soil_water_storage_properties)
- Street tree survival: [Roman and Scatena, 2011](https://earth.sas.upenn.edu/content/street-tree-survival-rates-meta-analysis-previous-studies-and-application-field-survey)
- Shaded surface temperatures: [US EPA](https://19january2021snapshot.epa.gov/heatislands/using-trees-and-vegetation-reduce-heat-islands_.html)
- Typeface: [Overpass](https://fonts.google.com/specimen/Overpass), SIL Open Font License
- Much of the code and text was generated with Claude Code (Anthropic)
