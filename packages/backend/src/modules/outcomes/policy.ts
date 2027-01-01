import type { ApiError } from '@plp/shared';

export type SessionStatus = 'scheduled' | 'active' | 'ended' | 'cancelled' | 'no_show';

export type SessionRecord = {
  id: string;
  userAId: string;
  userBId: string;
  status: SessionStatus;
  countedDurationSeconds: number;
};

export type OutcomeSnapshot = {
  id: string;
  sessionId: string;
  version: number;
  lastEditorId: string;
  approvedVersionA: number | null;
  approvedVersionB: number | null;
};

export type OutcomeFailure = {
  ok: false;
  status: 403 | 404 | 409;
  code: ApiError['error']['code'];
};

export type OutcomeDecision<T> = OutcomeFailure | { ok: true; value: T };

export type OutcomeWritePlan = {
  version: number;
  lastEditorId: string;
  approvedVersionA: number | null;
  approvedVersionB: number | null;
};

export function participantRole(session: Pick<SessionRecord, 'userAId' | 'userBId'>, userId: string): 'a' | 'b' | null {
  if (userId === session.userAId) return 'a';
  if (userId === session.userBId) return 'b';
  return null;
}

export function isMutuallyConfirmed(outcome: Pick<OutcomeSnapshot, 'version' | 'approvedVersionA' | 'approvedVersionB'>): boolean {
  return outcome.approvedVersionA === outcome.version && outcome.approvedVersionB === outcome.version;
}

export function viewerApprovalFlags(
  session: Pick<SessionRecord, 'userAId' | 'userBId'>,
  outcome: Pick<OutcomeSnapshot, 'version' | 'approvedVersionA' | 'approvedVersionB'>,
  viewerId: string,
) {
  const role = participantRole(session, viewerId);
  const viewerApproved = role === 'a'
    ? outcome.approvedVersionA === outcome.version
    : role === 'b'
      ? outcome.approvedVersionB === outcome.version
      : false;
  const partnerApproved = role === 'a'
    ? outcome.approvedVersionB === outcome.version
    : role === 'b'
      ? outcome.approvedVersionA === outcome.version
      : false;
  return {
    is_confirmed: isMutuallyConfirmed(outcome),
    viewer_approved: viewerApproved,
    partner_approved: partnerApproved,
  };
}

export function planOutcomeCreate(
  session: SessionRecord,
  actorId: string,
  existing: OutcomeSnapshot | null,
  blocked: boolean,
): OutcomeDecision<OutcomeWritePlan> {
  const role = participantRole(session, actorId);
  if (!role) return { ok: false, status: 403, code: 'FORBIDDEN' };
  if (blocked) return { ok: false, status: 403, code: 'FORBIDDEN' };
  if (session.status !== 'ended') return { ok: false, status: 409, code: 'STATE_CONFLICT' };
  if (existing) return { ok: false, status: 409, code: 'OUTCOME_VERSION_CONFLICT' };
  return {
    ok: true,
    value: {
      version: 1,
      lastEditorId: actorId,
      approvedVersionA: role === 'a' ? 1 : null,
      approvedVersionB: role === 'b' ? 1 : null,
    },
  };
}

export function planOutcomeEdit(
  session: SessionRecord,
  actorId: string,
  existing: OutcomeSnapshot | null,
  expectedVersion: number,
  blocked: boolean,
): OutcomeDecision<OutcomeWritePlan> {
  const role = participantRole(session, actorId);
  if (!role) return { ok: false, status: 403, code: 'FORBIDDEN' };
  if (blocked) return { ok: false, status: 403, code: 'FORBIDDEN' };
  if (session.status !== 'ended') return { ok: false, status: 409, code: 'STATE_CONFLICT' };
  if (!existing) return { ok: false, status: 404, code: 'NOT_FOUND' };
  if (existing.version !== expectedVersion) return { ok: false, status: 409, code: 'OUTCOME_VERSION_CONFLICT' };
  const nextVersion = existing.version + 1;
  return {
    ok: true,
    value: {
      version: nextVersion,
      lastEditorId: actorId,
      approvedVersionA: role === 'a' ? nextVersion : null,
      approvedVersionB: role === 'b' ? nextVersion : null,
    },
  };
}

export function planOutcomeConfirm(
  session: SessionRecord,
  actorId: string,
  existing: OutcomeSnapshot | null,
  expectedVersion: number,
  blocked: boolean,
): OutcomeDecision<{ version: number; approvedVersionA: number | null; approvedVersionB: number | null }> {
  const role = participantRole(session, actorId);
  if (!role) return { ok: false, status: 403, code: 'FORBIDDEN' };
  if (blocked) return { ok: false, status: 403, code: 'FORBIDDEN' };
  if (session.status !== 'ended') return { ok: false, status: 409, code: 'STATE_CONFLICT' };
  if (!existing) return { ok: false, status: 404, code: 'NOT_FOUND' };
  if (existing.version !== expectedVersion) return { ok: false, status: 409, code: 'OUTCOME_VERSION_CONFLICT' };
  return {
    ok: true,
    value: {
      version: existing.version,
      approvedVersionA: role === 'a' ? existing.version : existing.approvedVersionA,
      approvedVersionB: role === 'b' ? existing.version : existing.approvedVersionB,
    },
  };
}
