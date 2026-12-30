import { describe, expect, it } from 'vitest';
import { compatibilitySchema, type Preference } from '../../src/contracts/index.js';
import {
  calculateCompatibility, explainCompatibility, isIntervalCoveredByAvailability, rankEligibleListings,
} from '../../src/matching/index.js';

const viewer: Preference = {
  topic: 'calculus', topic_tags: ['derivatives', 'limits'], knowledge_level: 1,
  goal_category: 'practicing_exercises', spoken_languages: ['en'],
};
const at = (time: string) => '2027-01-15T' + time + ':00.000Z';
const example = {
  id: 'b', author_level: 2 as const, topic_tags: ['derivatives', 'integrals'],
  goal_category: viewer.goal_category, scheduled_start_time: at('14:00'), created_at: at('11:00'),
};

describe('compatibility', () => {
  it('A / identical focus, goal and level', () => {
    const result = calculateCompatibility({
      topic_tags: ['asyncio', 'fastapi'], knowledge_level: 2, goal_category: 'completing_project',
    }, { topic_tags: ['fastapi', 'asyncio'], author_level: 2, goal_category: 'completing_project' });
    expect(result).toEqual({ score: 100, T: 1, G: 1, L: 1 });
    expect(explainCompatibility(result)).toEqual({ topics: 'identical', goal: 'shared', level: 'same' });
  });

  it('B / M-01 computes a set overlap, explains the match and preserves the listing snapshot', () => {
    const author: Preference = { ...viewer, knowledge_level: 2 };
    const snapshot = { ...example, author_level: author.knowledge_level };
    author.knowledge_level = 1;
    const result = compatibilitySchema.parse(calculateCompatibility(viewer, snapshot));
    expect(result).toMatchObject({ T: 1 / 3, G: 1, L: 0.5 });
    expect(result.score).toBeCloseTo(365 / 6, 12);
    expect(explainCompatibility(result)).toEqual({
      topics: 'partial',
      goal: 'shared',
      level: 'adjacent',
    });
    expect(calculateCompatibility({ ...viewer, topic_tags: [...viewer.topic_tags, 'limits'] },
      { ...snapshot, topic_tags: [...snapshot.topic_tags, 'derivatives'] })).toEqual(result);
  });

  it('C / partial topics, different goal and adjacent levels', () => {
    expect(calculateCompatibility(viewer, {
      ...example, topic_tags: ['limits'], goal_category: 'understanding_concept',
    })).toEqual({ T: 0.5, G: 0, L: 0.5, score: 32.5 });
  });

  it('D / a two-level gap contributes zero points', () => {
    expect(calculateCompatibility(viewer, {
      ...example, topic_tags: ['limits', 'series', 'sums'], author_level: 3, goal_category: 'preparing_assessment',
    })).toEqual({ T: 0.25, G: 0, L: 0, score: 10 });
  });

  it('distinguishes zero from a missing score', () => {
    const result = calculateCompatibility(viewer, {
      ...example, topic_tags: ['graphs'], author_level: 3, goal_category: 'preparing_assessment',
    });
    expect(result.score).toBe(0);
    expect(explainCompatibility(result)).toEqual({ topics: 'none', goal: 'different', level: 'two_apart' });
  });
});

describe('ordering of eligible candidates', () => {
  const newer = { ...example, id: 'c', scheduled_start_time: at('13:00'), created_at: at('12:00') };
  const rows = Object.freeze([example, { ...newer, created_at: at('10:00') }, { ...example, id: 'a' }]);
  const ids = (items: { listing: { id: string } }[]) => items.map(item => item.listing.id);

  it('resolves equal scores by start and ID, equal creation dates by ID', () => {
    const ranked = rankEligibleListings(viewer, rows, 'compatibility');
    expect(ids(ranked.items)).toEqual(['c', 'a', 'b']);
    expect(ranked.recommendedListingId).toBe('c');
    const chronological = rankEligibleListings(viewer, rows, 'chronological');
    expect(ids(chronological.items)).toEqual(['a', 'b', 'c']);
    expect(chronological.recommendedListingId).toBeNull();
    expect(chronological.items).toEqual(expect.arrayContaining(ranked.items));
    expect(rows.map(row => row.id)).toEqual(['b', 'c', 'a']);
  });

  it('does not break ties on the rounded score', () => {
    const extra = Array.from({ length: 50 }, (_, i) => String(i));
    const high = { ...example, topic_tags: ['limits', ...extra] };
    const low = { ...newer, topic_tags: [...high.topic_tags, 'additional'] };
    const ranked = rankEligibleListings(viewer, [low, high], 'compatibility');
    expect(ranked.items.map(i => i.compatibility.score?.toFixed(1))).toEqual(['48.3', '48.3']);
    expect(ids(ranked.items)).toEqual(['b', 'c']);
    expect(ids(rankEligibleListings(viewer, [low, high], 'chronological').items)).toEqual(['c', 'b']);
  });

  it.each([null, undefined, {}, { ...viewer, topic_tags: [] }, { ...viewer, topic_tags: [' '] },
    { ...viewer, knowledge_level: undefined }, { ...viewer, goal_category: undefined }])(
    'falls back without a scoring preference (%j)', preference => {
      const page = rankEligibleListings(preference, rows, 'compatibility');
      expect(page.sort).toBe('chronological');
      expect(page.recommendedListingId).toBeNull();
      expect(ids(page.items)).toEqual(['a', 'b', 'c']);
      for (const item of page.items) {
        expect(item.compatibility).toEqual({ score: null, reason: 'MISSING_PREFERENCES' });
        expect(explainCompatibility(item.compatibility)).toBeNull();
      }
    });

  it('does not manufacture candidates for an empty pool', () => {
    expect(rankEligibleListings(viewer, [], 'compatibility')).toEqual({ sort: 'compatibility', items: [], recommendedListingId: null });
    expect(rankEligibleListings(null, [], 'compatibility')).toEqual({ sort: 'chronological', items: [], recommendedListingId: null });
  });
});

describe('V-01 / availability in UTC', () => {
  const interval = (start: string, end: string) => ({ starts_at: at(start), ends_at: at(end) });
  const target = interval('14:00', '15:00');
  const last = interval('14:30', '15:00');
  it('joins adjacent, nested and overlapping slots regardless of order or profile time zone', () => {
    const slots = Object.freeze([last, interval('14:10', '14:15'), interval('14:00', '14:30')]);
    expect(isIntervalCoveredByAvailability(target, slots)).toBe(true);
    expect(isIntervalCoveredByAvailability(target, [last, interval('13:55', '14:35')])).toBe(true);
    expect(isIntervalCoveredByAvailability(target, [interval('13:00', '16:00')])).toBe(true);
  });
  it('rejects gaps, missing endpoints, invalid targets and missing schedules', () => {
    expect(isIntervalCoveredByAvailability(target, [interval('14:00', '14:29'), last])).toBe(false);
    expect(isIntervalCoveredByAvailability(target, [interval('14:01', '15:00')])).toBe(false);
    expect(isIntervalCoveredByAvailability(target, [interval('14:00', '14:59')])).toBe(false);
    expect(isIntervalCoveredByAvailability(interval('14:00', '14:00'), [target])).toBe(false);
    expect(isIntervalCoveredByAvailability(target, [{ ...target, ends_at: 'invalid' }])).toBe(false);
    expect(isIntervalCoveredByAvailability(target, [])).toBe(false);
    expect(isIntervalCoveredByAvailability(target, undefined)).toBe(false);
  });
});
