import assert from 'node:assert/strict'
import test from 'node:test'
import prototype from '../../prototype/app.js'
import { rankEligibleListings } from '@plp/shared'
import { chronological, ranked, rankedScores, scenarios } from './baseline-fixtures.mjs'

// Approved only for the two controlled datasets in docs/stage0-contracts.md.
const goals = {
  exam_prep: 'preparing_assessment', concept_mastery: 'understanding_concept',
  code_review: 'completing_project', assignment_help: 'practicing_exercises',
}
const levels = { beginner: 1, intermediate: 2, advanced: 3 }
const utc = value => new Date(value).toISOString()

for (const scenario of scenarios) {
  for (const [placement, order] of Object.entries(chronological)) {
    test(scenario.id + ' / ' + placement, () => {
      prototype.loadEvaluationStudyDataset({ scenario: scenario.id, chronoPlacement: placement, resetTelemetry: true })
      const viewer = { topic_tags: scenario.tags, knowledge_level: 2, goal_category: goals[scenario.goal] }
      const rows = prototype.store.studyListings.filter(l => l.channel_id === scenario.channel).map(l => ({
        id: l.id, topic_tags: l.topic_tags, author_level: levels[l.author_level], goal_category: goals[l.study_goal],
        scheduled_start_time: utc(l.starts_at), created_at: utc(l.created_at),
      }))
      const sorted = rankEligibleListings(viewer, rows, 'compatibility')
      const recent = rankEligibleListings(viewer, rows, 'chronological')
      assert.equal(sorted.sort, 'compatibility')
      assert.equal(recent.sort, 'chronological')
      assert.deepEqual(sorted.items.map(i => i.listing.id), ranked.map(id => scenario.prefix + id))
      assert.deepEqual(recent.items.map(i => i.listing.id), order.map(id => scenario.prefix + id))
      for (const [index, card] of sorted.items.entries()) {
        assert.ok(Math.abs(card.compatibility.score - rankedScores[index]) < 1e-10)
        assert.deepEqual(recent.items.find(i => i.listing.id === card.listing.id), card)
      }
    })
  }
}
