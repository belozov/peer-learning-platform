import assert from 'node:assert/strict'
import test from 'node:test'
import prototype from '../../prototype/app.js'
import { chronological, coverage, ranked, rankedScores, scenarios, scores } from './baseline-fixtures.mjs'

const { store } = prototype
const participantCode = 'SYNTHETIC'

function load(scenario = scenarios[0], chronoPlacement = 'early', resetTelemetry = true) {
  prototype.loadEvaluationStudyDataset({ scenario: scenario.id, chronoPlacement, resetTelemetry })
  return store.users['u-study']
}

function feed(mode, channel = 'chan-algo') {
  return prototype.getCandidateFeed('u-study', channel, mode)
}

for (const { name, viewer, listing, expected } of scores) {
  test(name, () => {
    const actual = prototype.calculateCompatibility(viewer, listing)
    assert.equal(actual.eligibleForScoring, true)
    for (const term of ['T', 'G', 'L']) assert.equal(actual[term], expected[term])
    assert.ok(Math.abs(actual.unroundedScore - expected.score) < 1e-10)
    assert.equal(actual.displayScore, expected.display)
  })
}

test('M-01 uses the listing level after a profile edit', () => {
  load()
  const before = feed('compatibility').items[0]
  store.users[before.listing.author_id].knowledge_level = 'beginner'
  const after = feed('compatibility').items[0]
  assert.equal(after.listing.id, 'study-a01')
  assert.equal(after.listing.author_level, 'intermediate')
  assert.equal(after.compat.unroundedScore, 100)
})

for (const [field, value] of Object.entries({ topic_tags: [], knowledge_level: null, study_goal: null })) {
  test('M-01 chronological fallback without ' + field, () => {
    const viewer = load()
    viewer[field] = value
    const result = feed('compatibility')
    assert.equal(result.activeSortMode, 'chronological')
    assert.deepEqual(result.items.map(x => x.listing.id), chronological.early.map(id => 'study-a' + id))
    for (const { compat } of result.items) {
      assert.equal(compat.eligibleForScoring, false)
      assert.equal(compat.unroundedScore, null)
      assert.equal(compat.displayScore, 'N/A')
    }
  })
}

for (const [name, slots, covered] of coverage) {
  test('V-01 ' + name, () => {
    const at = hhmm => '2026-11-02T' + hhmm + ':00Z'
    const availability = slots.map(([start, end]) => ({ starts_at: at(start), ends_at: at(end) }))
    assert.equal(prototype.isIntervalCoveredByAvailability(
      Date.parse(at('14:00')), Date.parse(at('15:00')), availability,
    ), covered)
  })
}

test('V-01 timezone change preserves UTC coverage', () => {
  const viewer = load()
  const before = structuredClone(viewer.availability)
  viewer.timezone = 'Asia/Almaty'
  assert.equal(feed('compatibility').items.length, 10)
  assert.deepEqual(viewer.availability, before)
})

for (const scenario of scenarios) {
  const { id, channel, prefix, date, tags, goal } = scenario
  const ids = suffixes => suffixes.map(s => prefix + s)
  for (const [placement, order] of Object.entries(chronological)) {
    test(id + ' / ' + placement, () => {
      const viewer = load(scenario, placement)
      assert.deepEqual(viewer.topic_tags, tags)
      assert.equal(viewer.study_goal, goal)
      const cards = new Map()
      for (const [condition, expected] of [['compatibility', ranked], ['chronological', order]]) {
        const { items, activeSortMode } = feed(condition, channel)
        assert.equal(activeSortMode, condition)
        assert.deepEqual(items.map(x => x.listing.id), ids(expected))
        for (const [index, { listing, compat }] of items.entries()) {
          assert.equal(listing.starts_at.slice(0, 10), date)
          assert.equal(prototype.isValidStudyChoice(viewer, listing, 45), ids(['01', '02']).includes(listing.id))
          if (condition === 'compatibility') {
            assert.ok(Math.abs(compat.unroundedScore - rankedScores[index]) < 1e-10)
            cards.set(listing.id, structuredClone(compat))
          } else {
            assert.deepEqual(compat, cards.get(listing.id))
          }
        }
        prototype.startStudySelectionTrial({ participantCode, scenarioId: id, condition, channelId: channel })
        const record = prototype.recordStudySelection(prefix + '02')
        assert.equal(record.is_valid_choice, true)
        assert.equal(record.chrono_placement, placement)
        assert.deepEqual(record.displayed_order_ids, ids(expected))
        assert.deepEqual([...record.eligible_listing_ids].sort(), ids(ranked).sort())
      }
    })
  }
}

test('two study blocks survive the scenario switch', () => {
  for (const [index, scenario] of scenarios.entries()) {
    load(scenario, 'middle', index === 0)
    prototype.startStudySelectionTrial({
      participantCode, scenarioId: scenario.id, channelId: scenario.channel,
      condition: index === 0 ? 'chronological' : 'compatibility',
    })
    assert.equal(prototype.recordStudySelection(scenario.prefix + '01').success, true)
  }
  const records = prototype.exportStudyTelemetry(participantCode)
  assert.deepEqual(records.map(r => r.scenario_id), scenarios.map(s => s.id))
})

const block = (blocker_id, blocked_id) => store.userBlocks.push({ blocker_id, blocked_id })
const booking = (user_a_id, status, starts_at = '2026-11-02T11:44:00Z') => store.studySessions.push({
  user_a_id, user_b_id: 'other', status, starts_at, ends_at: '2026-11-02T12:00:00Z',
})

for (const [name, change, included = false] of [
  ['left channel', v => {
    store.channelMemberships = store.channelMemberships.filter(m => m.user_id !== v.id)
  }],
  ['missing language', v => { v.languages = [] }],
  ['missing availability', v => { v.availability = [] }],
  ['wrong language', (_, l) => { l.language = 'ru' }],
  ['own listing', (v, l) => { l.author_id = v.id }],
  ['matched listing', (_, l) => { l.status = 'matched' }],
  ['already started', (_, l) => { store.demoClock = l.starts_at }],
  ['viewer blocked author', (v, l) => block(v.id, l.author_id)],
  ['author blocked viewer', (v, l) => block(l.author_id, v.id)],
  ['viewer collision', v => booking(v.id, 'scheduled')],
  ['author collision', (_, l) => booking(l.author_id, 'active')],
  ['adjacent booking', v => booking(v.id, 'scheduled', '2026-11-02T11:45:00Z'), true],
]) {
  test('strict eligibility / ' + name, () => {
    const viewer = load()
    const target = feed('compatibility').items[0].listing
    assert.equal(target.id, 'study-a01')
    change(viewer, target)
    const pool = mode => feed(mode).items.map(item => item.listing.id).sort()
    const ids = pool('compatibility')
    assert.equal(ids.includes(target.id), included)
    assert.deepEqual(pool('chronological'), ids)
  })
}
