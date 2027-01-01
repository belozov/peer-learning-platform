import { describe, expect, it } from 'vitest';
import {
  isMutuallyConfirmed,
  planOutcomeConfirm,
  planOutcomeCreate,
  planOutcomeEdit,
  type OutcomeSnapshot,
  type SessionRecord,
} from '../../../src/modules/outcomes/policy.js';

const endedSession: SessionRecord = {
  id: 'S1',
  userAId: 'A',
  userBId: 'B',
  status: 'ended',
  countedDurationSeconds: 600,
};

const v1ByA: OutcomeSnapshot = {
  id: 'O1',
  sessionId: 'S1',
  version: 1,
  lastEditorId: 'A',
  approvedVersionA: 1,
  approvedVersionB: null,
};

describe('FR-12 & DEC-009 session outcome policies', () => {
  it('O-01: allows either participant to create v1 and partner to confirm v1', () => {
    expect(planOutcomeCreate(endedSession, 'A', null, false)).toEqual({
      ok: true,
      value: { version: 1, lastEditorId: 'A', approvedVersionA: 1, approvedVersionB: null },
    });
    expect(planOutcomeCreate(endedSession, 'B', null, false)).toEqual({
      ok: true,
      value: { version: 1, lastEditorId: 'B', approvedVersionA: null, approvedVersionB: 1 },
    });
    const confirmed = planOutcomeConfirm(endedSession, 'B', v1ByA, 1, false);
    expect(confirmed).toEqual({
      ok: true,
      value: { version: 1, approvedVersionA: 1, approvedVersionB: 1 },
    });
    expect(isMutuallyConfirmed({ ...v1ByA, approvedVersionB: 1 })).toBe(true);
    expect(isMutuallyConfirmed(v1ByA)).toBe(false);
  });

  it('O-02 & O-03: edit increments version, resets prior approvals, and rejects stale expected_version', () => {
    const confirmedV1: OutcomeSnapshot = { ...v1ByA, approvedVersionB: 1 };
    const edited = planOutcomeEdit(endedSession, 'A', confirmedV1, 1, false);
    expect(edited).toEqual({
      ok: true,
      value: { version: 2, lastEditorId: 'A', approvedVersionA: 2, approvedVersionB: null },
    });

    const v2: OutcomeSnapshot = {
      ...v1ByA,
      version: 2,
      approvedVersionA: 2,
      approvedVersionB: null,
    };
    expect(planOutcomeConfirm(endedSession, 'B', v2, 1, false)).toEqual({
      ok: false,
      status: 409,
      code: 'OUTCOME_VERSION_CONFLICT',
    });
    expect(planOutcomeEdit(endedSession, 'B', v2, 1, false)).toEqual({
      ok: false,
      status: 409,
      code: 'OUTCOME_VERSION_CONFLICT',
    });
    expect(planOutcomeCreate(endedSession, 'B', v1ByA, false)).toEqual({
      ok: false,
      status: 409,
      code: 'OUTCOME_VERSION_CONFLICT',
    });
  });

  it('forbids outsiders, blocked pairs, and non-ended sessions', () => {
    expect(planOutcomeCreate(endedSession, 'C', null, false)).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(planOutcomeEdit(endedSession, 'C', v1ByA, 1, false)).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(planOutcomeConfirm(endedSession, 'C', v1ByA, 1, false)).toMatchObject({ status: 403, code: 'FORBIDDEN' });

    expect(planOutcomeCreate(endedSession, 'A', null, true)).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(planOutcomeEdit(endedSession, 'A', v1ByA, 1, true)).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(planOutcomeConfirm(endedSession, 'B', v1ByA, 1, true)).toMatchObject({ status: 403, code: 'FORBIDDEN' });

    for (const status of ['scheduled', 'active', 'cancelled', 'no_show'] as const) {
      const s = { ...endedSession, status };
      expect(planOutcomeCreate(s, 'A', null, false)).toMatchObject({ status: 409, code: 'STATE_CONFLICT' });
      expect(planOutcomeEdit(s, 'A', v1ByA, 1, false)).toMatchObject({ status: 409, code: 'STATE_CONFLICT' });
      expect(planOutcomeConfirm(s, 'B', v1ByA, 1, false)).toMatchObject({ status: 409, code: 'STATE_CONFLICT' });
    }

    expect(planOutcomeEdit(endedSession, 'A', null, 1, false)).toMatchObject({ status: 404, code: 'NOT_FOUND' });
    expect(planOutcomeConfirm(endedSession, 'B', null, 1, false)).toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });
});
