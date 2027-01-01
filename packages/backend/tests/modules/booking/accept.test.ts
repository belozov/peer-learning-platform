import { describe, expect, it } from 'vitest';
import { planAcceptance } from '../../../src/modules/booking/accept.js';
import { submitResponse, withdrawResponse } from '../../../src/modules/responses/transitions.js';

const listing = { id: 'L', authorId: 'A', status: 'open', startsAt: 10 } as const;
const row = { id: 'R', listingId: 'L', respondentId: 'B', status: 'pending' } as const;
const eligible = {
  authorMember: true, respondentMember: true, bothAccountsAllowed: true, blockedEitherWay: false,
  bothSpeakLanguage: true, fullRespondentAvailability: true, eitherHasCollision: false,
};

describe('FR-07–09 response and acceptance decisions', () => {
  it('rejects self-response and cross-user writes', () => {
    expect(submitResponse('A', listing, null, eligible, 0)).toMatchObject({
      status: 400, code: 'CANNOT_RESPOND_TO_OWN_LISTING',
    });
    expect(submitResponse('C', listing, row, eligible, 0)).toMatchObject({ status: 403 });
    expect(withdrawResponse('A', listing, row)).toMatchObject({ status: 403 });
    expect(planAcceptance('C', listing, [row], 'R', eligible, 0)).toMatchObject({ status: 403 });
    expect(planAcceptance('A', listing, [{ ...row, listingId: 'X' }], 'R', eligible, 0)).toMatchObject({ status: 403 });
  });

  it('R-01: insert once, withdraw idempotently, then reuse the response ID', () => {
    expect(submitResponse('B', listing, null, eligible, 0)).toEqual({ ok: true, value: { status: 'pending', reuseId: null } });
    expect(submitResponse('B', listing, row, eligible, 0)).toMatchObject({ status: 409 });
    const withdrawn = { ...row, status: 'withdrawn' } as const;
    for (const current of [row, withdrawn]) {
      expect(withdrawResponse('B', listing, current)).toEqual({ ok: true, value: 'withdrawn' });
    }
    expect(submitResponse('B', listing, withdrawn, eligible, 0)).toEqual({ ok: true, value: { status: 'pending', reuseId: 'R' } });
    expect(planAcceptance('A', listing, [withdrawn], 'R', eligible, 0)).toMatchObject({ status: 409 });
  });

  it.each(['accepted', 'declined'] as const)('rejects attempts to revive a %s response', status => {
    const terminal = { ...row, status };
    expect(withdrawResponse('B', listing, terminal)).toMatchObject({ status: 409 });
    expect(submitResponse('B', listing, terminal, eligible, 0)).toMatchObject({ status: 409 });
    expect(planAcceptance('A', listing, [terminal], 'R', eligible, 0)).toMatchObject({ status: 409 });
  });

  it.each([
    ['authorMember', 'FORBIDDEN'], ['respondentMember', 'FORBIDDEN'],
    ['bothAccountsAllowed', 'FORBIDDEN'], ['blockedEitherWay', 'FORBIDDEN'],
    ['bothSpeakLanguage', 'NOT_ELIGIBLE'], ['fullRespondentAvailability', 'NOT_ELIGIBLE'],
    ['eitherHasCollision', 'SCHEDULE_CONFLICT'],
  ] as const)('rechecks %s on re-submission and acceptance', (field, code) => {
    const pair = { ...eligible, [field]: !eligible[field] };
    expect(submitResponse('B', listing, { ...row, status: 'withdrawn' }, pair, 0)).toMatchObject({ code });
    expect(planAcceptance('A', listing, [row], 'R', pair, 0)).toMatchObject({ code });
  });

  it.each(['matched', 'closed', 'cancelled'] as const)('cannot accept or submit on a %s listing', status => {
    const closed = { ...listing, status };
    expect(submitResponse('B', closed, null, eligible, 0)).toMatchObject({ status: 409 });
    expect(planAcceptance('A', closed, [row], 'R', eligible, 0)).toMatchObject({ status: 409 });
  });

  it('rejects a listing exactly at its start', () => {
    expect(planAcceptance('A', listing, [row], 'R', eligible, 10)).toMatchObject({ status: 409 });
  });

  it('plans one session, declines other pending rows only and forbids a second winner', () => {
    const other = { ...row, id: 'other', respondentId: 'C' };
    const withdrawn = { ...row, id: 'old', respondentId: 'D', status: 'withdrawn' } as const;
    const result = planAcceptance('A', listing, [other, row, withdrawn], 'R', eligible, 0);
    expect(result).toEqual({ ok: true, value: {
      listingStatus: 'matched', acceptedId: 'R', declinedIds: ['other'],
      session: { listingId: 'L', authorId: 'A', respondentId: 'B', status: 'scheduled' },
    } });
    expect(planAcceptance('A', listing, [other, { ...row, status: 'accepted' }], 'other', eligible, 0))
      .toMatchObject({ status: 409 });
  });
});
