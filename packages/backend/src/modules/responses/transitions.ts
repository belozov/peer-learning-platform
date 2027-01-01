import { collision, conflict, forbidden } from '../channels/access.js';
import type { Decision, Denial } from '../channels/access.js';
import { isOpen } from '../listings/policy.js';
import type { Listing } from '../listings/policy.js';

export type ResponseRow = {
  id: string;
  listingId: string;
  respondentId: string;
  status: 'pending' | 'withdrawn' | 'accepted' | 'declined';
};

// Facts for this exact listing and respondent, reloaded after locking both participants.
export type Pair = {
  authorMember: boolean;
  respondentMember: boolean;
  bothAccountsAllowed: boolean;
  blockedEitherWay: boolean;
  bothSpeakLanguage: boolean;
  fullRespondentAvailability: boolean;
  eitherHasCollision: boolean;
};

export function eligibilityDenial(
  listing: Listing,
  respondentId: string,
  pair: Pair,
  now: number,
): Denial | undefined {
  if (!pair.authorMember || !pair.respondentMember || !pair.bothAccountsAllowed || pair.blockedEitherWay) {
    return forbidden;
  }
  if (respondentId === listing.authorId) {
    return { ok: false, status: 400, code: 'CANNOT_RESPOND_TO_OWN_LISTING' };
  }
  if (!isOpen(listing, now)) return conflict;
  if (!pair.bothSpeakLanguage || !pair.fullRespondentAvailability) {
    return { ok: false, status: 409, code: 'NOT_ELIGIBLE' };
  }
  if (pair.eitherHasCollision) return collision;
}

export function submitResponse(
  actorId: string,
  listing: Listing,
  existing: ResponseRow | null,
  pair: Pair,
  now: number,
): Decision<{ status: 'pending'; reuseId: string | null }> {
  if (existing && (existing.listingId !== listing.id || existing.respondentId !== actorId)) return forbidden;
  const denial = eligibilityDenial(listing, actorId, pair, now);
  if (denial) return denial;
  if (existing && existing.status !== 'withdrawn') return conflict;
  return { ok: true, value: { status: 'pending', reuseId: existing?.id ?? null } };
}

export function withdrawResponse(
  actorId: string,
  listing: Listing,
  row: ResponseRow,
): Decision<'withdrawn'> {
  // Withdrawing an existing application does not require an available time slot.
  if (row.listingId !== listing.id || actorId !== row.respondentId) return forbidden;
  if (row.status === 'accepted' || row.status === 'declined') return conflict;
  return { ok: true, value: 'withdrawn' };
}
