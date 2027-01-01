import { MIN_REVIEW_DURATION_SECONDS, type ApiError } from '@plp/shared';
import { participantRole, type SessionRecord } from '../outcomes/policy.js';

export type ReviewFailure = {
  ok: false;
  status: 403 | 409;
  code: ApiError['error']['code'];
};

export type ReviewDecision<T> = ReviewFailure | { ok: true; value: T };

export function isSessionReviewEligible(session: Pick<SessionRecord, 'status' | 'countedDurationSeconds'>): boolean {
  return session.status === 'ended' && session.countedDurationSeconds >= MIN_REVIEW_DURATION_SECONDS;
}

/**
 * FR-13 & FR-16: Eligible post-session reviews require an ended session with at least
 * 300 accounted seconds, a participant actor, and server-derived recipient.
 * Blocking does not revoke review eligibility (access-matrix §3.1.4).
 */
export function planReviewSubmission(
  session: SessionRecord,
  actorId: string,
): ReviewDecision<{ reviewerId: string; recipientId: string }> {
  const role = participantRole(session, actorId);
  if (!role) return { ok: false, status: 403, code: 'FORBIDDEN' };
  if (session.status !== 'ended') return { ok: false, status: 409, code: 'STATE_CONFLICT' };
  if (session.countedDurationSeconds < MIN_REVIEW_DURATION_SECONDS) {
    return { ok: false, status: 409, code: 'NOT_ELIGIBLE' };
  }
  const recipientId = role === 'a' ? session.userBId : session.userAId;
  return { ok: true, value: { reviewerId: actorId, recipientId } };
}
