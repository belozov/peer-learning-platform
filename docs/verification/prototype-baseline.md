# D0 · Matching baseline

Reproduced against `d3fec69` on Node 24.11.1. These are synthetic checks of the
[prototype](../../prototype/app.js). They measure neither participant outcomes
nor server enforcement. Run both commands from the repository root.

```sh
node --test tests/study/prototype-baseline.test.mjs
npm run test:prototype
```

All 32 baseline checks and all 18 existing prototype checks passed.
The [reference inputs and results](../../tests/study/baseline-fixtures.mjs)
have no runtime imports. The [test adapter](../../tests/study/prototype-baseline.test.mjs)
compares the implementation with those fixed expectations.

## Expected and observed results

| [Scoring examples](../compatibility-rules.md) | T | G | L | Display |
|---|---:|---:|---:|---:|
| A | 1 | 1 | 1 | 100.0 / 100 |
| B and M-01 | 1/3 | 1 | 0.5 | 60.8 / 100 |
| C | 0.5 | 0 | 0.5 | 32.5 / 100 |
| D | 0.25 | 0 | 0 | 10.0 / 100 |

For B the exact score is 365/6. C and D use concrete synthetic tags to realize
the specified fractions. [M-01 and V-01](../requirements-spec.md) also cover
the listing level snapshot, missing preferences, and UTC coverage. Removing
tags, goal or level yields chronological results with null scores. Removing
language or availability leaves the strict feed empty. Two adjacent half-hour
slots cover 14:00–15:00 UTC. Ending the first slot at 14:29 breaks coverage.
The timezone check changes the in-memory profile only.

Both the algorithms exam and the web review have ten eligible listings.
The two modes retain identical IDs, scores and explanations. Only suffixes
`01` and `02` satisfy the 45-minute task. Positions below start at one.

| Scenario | Compatibility | Early | Middle | Late |
|---|---|---|---|---|
| Algorithms (`study-a`) | 1, 4 | 2, 3 | 5, 6 | 9, 10 |
| Web (`study-w`) | 1, 4 | 2, 3 | 5, 6 | 9, 10 |

## Differences to resolve before reusing the dataset

- **Goals.** The prototype compares raw `study_goal` strings. The
  [data model](../data-model.md) uses `goal_category`. For these fixtures,
  `exam_prep` corresponds to `preparing_assessment` and `concept_mastery` to
  `understanding_concept`. Possible proxies for `code_review` and
  `assignment_help` are `completing_project` and `practicing_exercises`.
  These last two need a content decision. Keep the four categories distinct
  when replicating the experiment or G and the order may change.
- **Profile and validation.** The study swaps a single viewer profile between
  tasks. V1 stores per-topic preferences and levels 1–3. The prototype accepts
  unknown nonempty level strings as beginner. Setting the web viewer's level
  to `invalid` still scores `study-w01` at 87.5. Validate levels on input.
- **Dates.** The demo clock is fixed at 2026-11-01 14:00 UTC. Algorithms runs
  on November 2 and web on November 3. Real wall time can exclude the entire
  dataset as past. Freeze the test clock or shift listings, availability and
  creation times together. Convert explicit ends to duration minutes in V1.
- **Interpretation.** The [evaluation plan](../evaluation-plan.md) describes
  high scores as exact topic overlap. Suffix `07` earns 80 with T = 0.5 and
  lasts 30 minutes. Suffix `09` earns 60 with T = 0. Use the task's explicit
  validity criteria independently of score bands. All six expected placements
  matched the plan.
