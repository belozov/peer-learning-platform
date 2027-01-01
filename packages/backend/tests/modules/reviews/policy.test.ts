import { describe, expect, it } from 'vitest';
import { isSessionReviewEligible, planReviewSubmission } from '../../../src/modules/reviews/policy.js';
import type { SessionRecord } from '../../../src/modules/outcomes/policy.js';

const base: SessionRecord = {
  id: 'S1',
  userAId: 'A',
  userBId: 'B',
  status: 'ended',
  countedDurationSeconds: 300,
};

describe('FR-13 review eligibility policy', () => {
  it('enforces the exact 299s vs 300s duration boundary', () => {
    const shortSession = { ...base, countedDurationSeconds: 299 };
    expect(isSessionReviewEligible(shortSession)).toBe(false);
    expect(planReviewSubmission(shortSession, 'A')).toEqual({
      ok: false,
      status: 409,
      code: 'NOT_ELIGIBLE',
    });

    expect(isSessionReviewEligible(base)).toBe(true);
    expect(planReviewSubmission(base, 'A')).toEqual({
      ok: true,
      value: { reviewerId: 'A', recipientId: 'B' },
    });
    expect(planReviewSubmission(base, 'B')).toEqual({
      ok: true,
      value: { reviewerId: 'B', recipientId: 'A' },
    });
  });

  it('rejects outsiders and non-ended sessions', () => {
    expect(planReviewSubmission(base, 'C')).toEqual({
      ok: false,
      status: 403,
      code: 'FORBIDDEN',
    });

    for (const status of ['scheduled', 'active', 'cancelled', 'no_show'] as const) {
      const s = { ...base, status };
      expect(isSessionReviewEligible(s)).toBe(false);
      expect(planReviewSubmission(s, 'A')).toEqual({
        ok: false,
        status: 409,
        code: 'STATE_CONFLICT',
      });
    }
  });
});
