# D1 · Shared matching checks

Run from the root, building shared before the parity checks.

```sh
npm run typecheck -w @plp/shared
npm run test -w @plp/shared
npm run build -w @plp/shared
node --test tests/study/prototype-baseline.test.mjs tests/study/matching-parity.test.mjs
python tests/study/sensitivity_analysis.py
```

The [pure functions](../../packages/shared/src/matching/index.ts) consume the
[discovery contract](../stage0-contracts.md). Select the preference for the
channel domain and validate listings first. Server callers must check access,
status, time, self-exclusion, blocks, language, availability and bilateral
conflicts before ranking. A missing schedule or language prevents strict
discovery even if the three scoring inputs exist.

- Pass the full UTC interval and dated slots to `isIntervalCoveredByAvailability`.
  Use ISO timestamps with milliseconds and Z. Adjacent slots count as continuous.
- `calculateCompatibility` returns the internal score or a missing-preference
  reason. `rankEligibleListings(preference, listings, sort)` returns the applied
  sort, all listing/compatibility pairs and the top recommended listing ID only
  in compatibility order. Page the sorted results afterwards.
- `explainCompatibility` gives qualitative topic, goal and level labels for
  localization, or null when scoring inputs are missing. Use this projection
  on discovery cards and keep the numeric results internal.

The [parity checks](../../tests/study/matching-parity.test.mjs) reproduced all
six [D0 orders](prototype-baseline.md) with identical scores in both modes.
The adapter translates fixture goals only. These checks use preselected
synthetic candidates and do not test server authorization or database latency.

## Weight sensitivity

The [standalone analysis](../../tests/study/sensitivity_analysis.py) transfers
10 points between each ordered pair of factors, holding the third fixed and
the total at 100. This is a diagnostic choice. Production stays at 40/35/25.
Both scenarios share the same factor vectors. Each row describes ten listings,
with earlier starts winning ties and positions counted from one.

| T | G | L | Valid 01 | Valid 02 | Listings changing position vs baseline |
|---:|---:|---:|---:|---:|---:|
| 40 | 35 | 25 | 1 | 4 | 0 |
| 50 | 25 | 25 | 1 | 5 | 3 |
| 50 | 35 | 15 | 1 | 4 | 0 |
| 30 | 45 | 25 | 1 | 4 | 2 |
| 30 | 35 | 35 | 1 | 5 | 8 |
| 40 | 45 | 15 | 1 | 4 | 3 |
| 40 | 25 | 35 | 1 | 5 | 4 |

The top choice stayed first in every run. The second valid choice dropped
from fourth to fifth in three variants. At 30/35/35, listing 09 with no
common tags overtook 02 because matching the level outweighed the partial
topic overlap. These synthetic results do not establish optimal weights or
measure learning outcomes.
