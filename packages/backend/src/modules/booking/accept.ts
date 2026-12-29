import { conflict, forbidden } from '../channels/access.js';
import type { Decision } from '../channels/access.js';
import type { Listing } from '../listings/policy.js';
import { eligibilityDenial } from '../responses/transitions.js';
import type { Pair, ResponseRow } from '../responses/transitions.js';

type Acceptance = {
  listingStatus: 'matched';
  acceptedId: string;
  declinedIds: string[];
  session: { listingId: string; authorId: string; respondentId: string; status: 'scheduled' };
};

// Plan only. The transaction must lock and reload the listing and all its responses,
// then apply this entire result together with the immutable interval from the listing.
export function planAcceptance(
  actorId: string,
  listing: Listing,
  rows: readonly ResponseRow[],
  selectedId: string,
  pair: Pair,
  now: number,
): Decision<Acceptance> {
  if (actorId !== listing.authorId || !pair.authorMember) return forbidden;
  const selected = rows.find(row => row.id === selectedId);
  if (!selected || rows.some(row => row.listingId !== listing.id)) return forbidden;
  const denial = eligibilityDenial(listing, selected.respondentId, pair, now);
  if (denial) return denial;
  if (selected.status !== 'pending' || rows.some(row => row.status === 'accepted')) return conflict;
  return {
    ok: true,
    value: {
      listingStatus: 'matched',
      acceptedId: selected.id,
      declinedIds: rows.filter(row => row.id !== selectedId && row.status === 'pending').map(row => row.id),
      session: {
        listingId: listing.id,
        authorId: actorId,
        respondentId: selected.respondentId,
        status: 'scheduled',
      },
    },
  };
}
