import { collision, conflict, forbidden, mayAccessChannelContent } from '../channels/access.js';
import type { ChannelViewer, Decision } from '../channels/access.js';

// Internal projections, not public request DTOs. All instants are epoch milliseconds.
export type Listing = {
  id: string;
  authorId: string;
  startsAt: number;
  status: 'open' | 'matched' | 'closed' | 'cancelled';
};

type Draft = {
  startsAt: number;
  durationMinutes: number;
  topicTags: readonly string[];
  authorLevel: 1 | 2 | 3;
  goalCategory: 'understanding_concept' | 'practicing_exercises' | 'preparing_assessment' | 'completing_project';
  language: string;
};

// The API schema validates enum values and resolves local times before this check.
export function createListing(
  viewer: ChannelViewer,
  draft: Draft,
  now: number,
  authorHasCollision: boolean,
): Decision<'open'> {
  if (!mayAccessChannelContent(viewer)) return forbidden;
  if (
    !Number.isFinite(draft.startsAt) || !(draft.startsAt > now) ||
    !Number.isInteger(draft.durationMinutes) || draft.durationMinutes < 15 || draft.durationMinutes > 180 ||
    !draft.topicTags.length || draft.topicTags.some(tag => !tag.trim()) || !draft.language.trim()
  ) return { ok: false, status: 400, code: 'INVALID_LISTING' };
  if (authorHasCollision) return collision;
  return { ok: true, value: 'open' };
}

export function managesListing(viewer: ChannelViewer, listing: Listing): boolean {
  return mayAccessChannelContent(viewer) && viewer.actor.id === listing.authorId;
}

export function isOpen(listing: Listing, now: number): boolean {
  return listing.status === 'open' && Number.isFinite(listing.startsAt) && listing.startsAt > now;
}

export function changeListing(
  viewer: ChannelViewer,
  listing: Listing,
  now: number,
  action: 'edit' | 'cancel',
  hasAnyResponse: boolean,
): Decision<'open' | 'cancelled'> {
  if (!managesListing(viewer, listing)) return forbidden;
  if (!isOpen(listing, now) || (action === 'edit' && hasAnyResponse)) return conflict;
  return { ok: true, value: action === 'edit' ? 'open' : 'cancelled' };
}
