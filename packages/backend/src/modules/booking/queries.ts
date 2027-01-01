import type { PoolClient } from 'pg';
import {
  explainCompatibility, listingPageSchema, listingSchema, rankEligibleListings,
  type ListingQuery, type Preference, type PublicUser, type StudyListing,
} from '@plp/shared';
import type { Listing } from '../listings/policy.js';
import { eligibilityDenial, type Pair } from '../responses/transitions.js';

export function internal(row: StudyListing): Listing {
  return { id: row.id, authorId: row.author_id, startsAt: Date.parse(row.scheduled_start_time), status: row.status };
}

export async function member(client: PoolClient, user: string, channel: string) {
  const result = await client.query('SELECT FROM channel_memberships WHERE user_id=$1 AND channel_id=$2', [user, channel]);
  return result.rowCount === 1;
}

export const listingFields = `
  id, channel_id, author_id, topic_tags, goal_category, goal_details, author_level, language,
  scheduled_start_time, duration_minutes, status, created_at`;

export function listingDTO(row: Record<string, unknown>) {
  return listingSchema.parse({
    ...row,
    scheduled_start_time: (row.scheduled_start_time as Date).toISOString(),
    created_at: (row.created_at as Date).toISOString(),
  });
}

export const publicProfile = `json_build_object('id', u.id, 'display_name', u.display_name,
  'avatar_url', u.avatar_url, 'bio', u.bio, 'timezone', u.timezone)`;

// One set-based eligibility query serves discovery, response and acceptance.
// A listing declares the author's availability. The respondent must cover the full range.
export async function candidates(client: PoolClient, viewer: string, channel: string, id: string | null) {
  const result = await client.query(`
    SELECT l.id, l.channel_id, l.author_id, l.topic_tags, l.goal_category, l.goal_details,
      l.author_level, l.language, l.scheduled_start_time, l.duration_minutes, l.status, l.created_at,
      ${publicProfile} AS author, r.status AS response_status,
      EXISTS (SELECT FROM channel_memberships WHERE channel_id=c.id AND user_id=u.id) AS "authorMember",
      EXISTS (SELECT FROM channel_memberships WHERE channel_id=c.id AND user_id=v.id) AS "respondentMember",
      (u.account_status='active' AND v.account_status='active' AND u.deleted_at IS NULL
        AND v.deleted_at IS NULL) AS "bothAccountsAllowed",
      EXISTS (SELECT FROM user_blocks WHERE (blocker_id=u.id AND blocked_id=v.id)
        OR (blocked_id=u.id AND blocker_id=v.id)) AS "blockedEitherWay",
      (SELECT count(DISTINCT user_id)=2 FROM learning_preferences
        WHERE user_id IN (u.id,v.id) AND topic=c.topic_domain
        AND l.language=ANY(spoken_languages)) AS "bothSpeakLanguage",
      coalesce((SELECT range_agg(tstzrange(starts_at, ends_at, '[)')) @> slot.period
        FROM availability_slots WHERE user_id=v.id), false) AS "fullRespondentAvailability",
      EXISTS (SELECT FROM study_sessions s WHERE s.status IN ('scheduled','active')
        AND (s.user_a_id IN (u.id,v.id) OR s.user_b_id IN (u.id,v.id))
        AND tstzrange(s.scheduled_start_time, s.scheduled_start_time + s.duration_minutes * interval '1 minute', '[)')
          && slot.period) AS "eitherHasCollision"
    FROM study_listings l JOIN channels c ON c.id=l.channel_id
    JOIN users u ON u.id=l.author_id JOIN users v ON v.id=$1
    LEFT JOIN listing_responses r ON r.listing_id=l.id AND r.respondent_id=v.id
    CROSS JOIN LATERAL (SELECT tstzrange(l.scheduled_start_time,
      l.scheduled_start_time + l.duration_minutes * interval '1 minute', '[)') AS period) slot
    WHERE c.id=$2 AND (($3::uuid IS NULL AND l.status='open') OR l.id=$3)`,
    [viewer, channel, id]);
  return result.rows.map(row => {
    const { author, response_status, authorMember, respondentMember, bothAccountsAllowed, blockedEitherWay,
      bothSpeakLanguage, fullRespondentAvailability, eitherHasCollision, ...fields } = row;
    const pair: Pair = { authorMember, respondentMember, bothAccountsAllowed, blockedEitherWay,
      bothSpeakLanguage, fullRespondentAvailability, eitherHasCollision };
    return { ...listingDTO(fields), pair, author: author as PublicUser, response_status };
  });
}

export async function discover(client: PoolClient, viewer: string, channel: string, query: ListingQuery) {
  const preference = await client.query<Preference>(`
    SELECT p.* FROM learning_preferences p JOIN channels c ON c.topic_domain=p.topic
    WHERE c.id=$1 AND p.user_id=$2`, [channel, viewer]);
  const rows = await candidates(client, viewer, channel, null);
  const now = Date.now();
  const eligible = rows.filter(row => !eligibilityDenial(internal(row), viewer, row.pair, now));
  const ranked = rankEligibleListings(preference.rows[0], eligible, query.sort);
  const start = query.cursor ? ranked.items.findIndex(item => item.listing.id === query.cursor) + 1 : 0;
  if (query.cursor && !start) return null;
  const page = ranked.items.slice(start, start + 30);
  const items = page.map(({ listing, compatibility }) => {
    const { author, response_status, pair, ...fields } = listing;
    return { listing: fields, author, response_status, compatibility: explainCompatibility(compatibility),
      recommended: ranked.recommendedListingId === listing.id,
      can_respond: response_status === null || response_status === 'withdrawn' };
  });
  return listingPageSchema.parse({ items, sort: ranked.sort,
    next_cursor: start + page.length < ranked.items.length ? page.at(-1)?.listing.id : null });
}
