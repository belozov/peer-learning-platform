// Internal decisions over server-loaded facts. Never take these flags from the client.
export type Actor = {
  id: string;
  role: 'learner' | 'admin';
};

export type ChannelViewer = {
  actor: Actor;
  member: boolean;
  canModerate?: boolean;
};

export type Denial =
  | { ok: false; status: 403; code: 'FORBIDDEN' }
  | { ok: false; status: 400; code: 'CANNOT_RESPOND_TO_OWN_LISTING' | 'INVALID_LISTING' }
  | { ok: false; status: 409; code: 'STATE_CONFLICT' | 'SCHEDULE_CONFLICT' | 'NOT_ELIGIBLE' };

export type Decision<T> = Denial | { ok: true; value: T };

export const forbidden = { ok: false, status: 403, code: 'FORBIDDEN' } as const;
export const conflict = { ok: false, status: 409, code: 'STATE_CONFLICT' } as const;
export const collision = { ok: false, status: 409, code: 'SCHEDULE_CONFLICT' } as const;

export function mayCreateCommunity(actor: Actor | null): boolean {
  return actor?.role === 'admin';
}

// FR-03: the parent community must exist, membership is not needed to create a channel.
export function mayCreateChannel(actor: Actor | null, communityExists: boolean): boolean {
  return actor !== null && communityExists;
}

export function membershipChange(
  viewer: ChannelViewer,
  action: 'join' | 'leave',
): 'insert' | 'delete' | 'unchanged' {
  if (viewer.member === (action === 'join')) return 'unchanged';
  return viewer.member ? 'delete' : 'insert';
}

export function mayAccessChannelContent(viewer: ChannelViewer): boolean {
  return viewer.member;
}

export function mayModerateChannel(viewer: ChannelViewer): boolean {
  return Boolean(viewer.canModerate) || viewer.actor.role === 'admin';
}

export function mayActOnPost(
  viewer: ChannelViewer,
  authorId: string,
  action: 'edit' | 'delete' | 'acknowledge' | 'hide',
): boolean {
  if (action === 'hide') return mayModerateChannel(viewer);
  if (!viewer.member) return false;
  return action === 'acknowledge' ? viewer.actor.id !== authorId : viewer.actor.id === authorId;
}
