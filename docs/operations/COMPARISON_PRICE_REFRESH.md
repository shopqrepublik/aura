# Refreshing the comparison prices (Engine V2.2)

## What happens on 2027-03-03

Every verified price in `web/lib/data/comparison-v2.2-core.json` has `valid_until: 2027-03-03`. The engine compares that date with the visitor's clock. It therefore ends at **2027-03-03 00:00 UTC** (01:00 in Paris), without a deployment and without an error:

- **Scanner and result cards** switch to Engine V2.0: ranges such as "8-10" instead of "~10", other comparisons, fewer choices. Valuations do not change.
- **Homepage** keeps its V2.2 comparisons, because they are calculated when the site is built. It would switch at the next build after the date.

One expired price can be enough. The launch gate needs a Paris, London and New York reference, and three for Kids, and there is little to spare.

## How we are warned

`npm run check:comparison-freshness` (in `web/`) prints the date, the days left and the sources. It fails when fewer than 30 days remain.

Nothing runs it automatically yet: put 2027-02-01 in a calendar. A weekly GitHub Actions job would do it, but adding one needs a GitHub token with the `workflow` permission.

## Refresh procedure

Start by 2027-02-01 and release by 2027-02-24.

1. Run `npm run check:comparison-freshness` and open the source of each listed price.
2. Edit the inputs, never the generated files in `web/lib/data`:
   - `Comparison-Engine-V2-2-Catalog.json`: `verified_at` and `valid_until` of each price that was really checked, and a changed `calculation_price_eur`;
   - `wave1Verification` in `web/scripts/generate-comparison-v22.mjs`: source, `source_price`, and any price repeated there, which overrides the catalogue.
3. Do not extend a date without checking the source. If a source is gone, find another one or leave that price to expire, then make sure that the gate still passes.
4. Give new dates in two groups at least a month apart, so that not everything expires on one day.
5. `node scripts/generate-comparison-v22.mjs`, then review the diff of `web/lib/data`: only the intended prices and dates may change.
6. `npm run check:comparison-freshness`, `npm run test:comparison-v22`, `npm run test:scale`, `npm run test:value`, `npm run build`, `npm run test:homepage`.
7. Preview, owner approval, production. Open the homepage and an existing result card and check the comparisons.

Rollback is a revert of that commit. Before 2027-03-03 it is safe; after that date the old catalogue is expired, and a revert means V2.0.

## Worth a look at the next refresh

- `ferrari_supercar`: the source says $346,950 (about EUR 318,000), the calculation uses EUR 368,000. The example on the homepage shows "about 10" with either.
- `netflix_year`: the source gives EUR 263.88 a year, the calculation uses EUR 240.
- `specialty_coffee`: the source is an article from November 2024.
- `iphone_16_pro_max`: a launch price from September 2024.

## Engine version by environment

`NEXT_PUBLIC_COMPARISON_ENGINE_VERSION=2.2` must be set in Vercel for **Production and Preview**. Without it a build uses V2.0. Until 2027-01-02 it was set for Production only, which is why automatic previews differed from the site.
