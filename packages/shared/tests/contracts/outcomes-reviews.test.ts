import { describe, expect, it } from 'vitest';
import {
  confirmOutcomeInputSchema,
  createOutcomeInputSchema,
  createReviewInputSchema,
  editOutcomeInputSchema,
  peerReviewSchema,
  reputationSchema,
  sessionOutcomeSchema,
  userReputationSchema,
} from '../../src/index.js';

const userA = '00000000-0000-4000-8000-000000000001';
const userB = '00000000-0000-4000-8000-000000000002';
const sessionId = '00000000-0000-4000-8000-000000000010';
const outcomeId = '00000000-0000-4000-8000-000000000020';
const reviewId = '00000000-0000-4000-8000-000000000030';
const timestamp = '2035-01-10T12:00:00.000Z';

describe('outcomes, reviews and reputation wire contracts', () => {
  it('validates outcome inputs and enforces derived mutual confirmation', () => {
    expect(createOutcomeInputSchema.parse({
      topics_covered: ['  Python  ', 'Async', 'Python'],
      outcome_notes: '   ',
    })).toEqual({
      topics_covered: ['Python', 'Async'],
      outcome_notes: null,
    });

    expect(createOutcomeInputSchema.safeParse({ topics_covered: [] }).success).toBe(false);
    expect(editOutcomeInputSchema.safeParse({
      expected_version: 0,
      topics_covered: ['Python'],
    }).success).toBe(false);
    expect(confirmOutcomeInputSchema.safeParse({ expected_version: 1, extra: true }).success).toBe(false);

    const draft = {
      id: outcomeId,
      session_id: sessionId,
      version: 1,
      last_editor_id: userA,
      approved_version_a: 1,
      approved_version_b: null,
      is_confirmed: false,
      viewer_approved: true,
      partner_approved: false,
      topics_covered: ['Python'],
      outcome_notes: null,
      created_at: timestamp,
      updated_at: timestamp,
    };
    expect(sessionOutcomeSchema.parse(draft)).toEqual(draft);
    expect(sessionOutcomeSchema.safeParse({ ...draft, is_confirmed: true }).success).toBe(false);
    expect(sessionOutcomeSchema.parse({
      ...draft,
      approved_version_b: 1,
      is_confirmed: true,
      partner_approved: true,
    }).is_confirmed).toBe(true);
  });

  it('validates review bounds and rejects self-reviews or extra fields', () => {
    expect(createReviewInputSchema.parse({ rating: 5, review_text: '  Great session!  ' })).toEqual({
      rating: 5,
      review_text: 'Great session!',
    });
    expect(createReviewInputSchema.safeParse({ rating: 0 }).success).toBe(false);
    expect(createReviewInputSchema.safeParse({ rating: 6 }).success).toBe(false);
    expect(createReviewInputSchema.safeParse({ rating: 4.5 }).success).toBe(false);
    expect(createReviewInputSchema.safeParse({ rating: 5, recipient_id: userB }).success).toBe(false);

    const review = {
      id: reviewId,
      session_id: sessionId,
      reviewer_id: userA,
      recipient_id: userB,
      rating: 5,
      review_text: null,
      created_at: timestamp,
    };
    expect(peerReviewSchema.parse(review)).toEqual(review);
    expect(peerReviewSchema.safeParse({ ...review, recipient_id: userA }).success).toBe(false);
  });

  it('enforces decomposed reputation invariants and strips private user fields', () => {
    const empty = {
      eligible_completed_sessions: 0,
      total_accounted_seconds: 0,
      average_rating: null,
      rating_count: 0,
      confirmed_outcomes_count: 0,
      helpful_acknowledgements_count: 0,
    };
    expect(reputationSchema.parse(empty)).toEqual(empty);
    expect(reputationSchema.safeParse({ ...empty, average_rating: 5 }).success).toBe(false);
    expect(reputationSchema.safeParse({ ...empty, rating_count: 1 }).success).toBe(false);

    const publicUser = {
      id: userA,
      display_name: 'Aliya',
      avatar_url: null,
      bio: null,
      timezone: 'Asia/Almaty',
    };
    expect(userReputationSchema.parse({ user: publicUser, reputation: empty }).reputation).toEqual(empty);
    expect(userReputationSchema.safeParse({
      user: { ...publicUser, email: 'aliya@example.invalid' },
      reputation: empty,
    }).success).toBe(false);
  });
});
