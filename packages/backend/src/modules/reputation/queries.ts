import type { PoolClient } from 'pg';
import {
  MIN_REVIEW_DURATION_SECONDS,
  publicUserSchema,
  reputationSchema,
  userReputationSchema,
  type Reputation,
  type UserReputation,
} from '@plp/shared';

type ReputationDbRow = {
  eligible_completed_sessions: number;
  total_accounted_seconds: number;
  average_rating: number | null;
  rating_count: number;
  confirmed_outcomes_count: number;
  helpful_acknowledgements_count: number;
};

type PublicTargetRow = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  timezone: string;
  account_status: string;
  deleted_at: Date | null;
};

/**
 * FR-19 & FR-13: Decomposed reputation indicators over verified records only.
 * Strictly excludes sessions under MIN_REVIEW_DURATION_SECONDS (300s), non-ended sessions,
 * unconfirmed outcomes, and caps peer review aggregation to 1 review per reviewer-recipient
 * pair per UTC calendar day.
 */
export async function queryReputation(client: PoolClient, userId: string): Promise<Reputation> {
  const result = await client.query<ReputationDbRow>(
    `SELECT
       (SELECT count(*)::int
        FROM study_sessions s
        WHERE (s.user_a_id = $1 OR s.user_b_id = $1)
          AND s.status = 'ended'
          AND s.counted_duration_seconds >= $2) AS eligible_completed_sessions,
       (SELECT coalesce(sum(s.counted_duration_seconds), 0)::int
        FROM study_sessions s
        WHERE (s.user_a_id = $1 OR s.user_b_id = $1)
          AND s.status = 'ended'
          AND s.counted_duration_seconds >= $2) AS total_accounted_seconds,
       (SELECT count(*)::int
        FROM session_outcomes o
        JOIN study_sessions s ON s.id = o.session_id
        WHERE (s.user_a_id = $1 OR s.user_b_id = $1)
          AND s.status = 'ended'
          AND s.counted_duration_seconds >= $2
          AND o.approved_version_a = o.version
          AND o.approved_version_b = o.version) AS confirmed_outcomes_count,
       (SELECT count(*)::int
        FROM post_acknowledgements a
        JOIN posts p ON p.id = a.post_id
        WHERE p.author_id = $1
          AND NOT p.is_hidden
          AND p.publication_status = 'published'
          AND p.deleted_at IS NULL
          AND a.user_id <> p.author_id) AS helpful_acknowledgements_count,
       ratings.average_rating,
       ratings.rating_count
     FROM (
       SELECT
         CASE WHEN count(*) > 0 THEN round(avg(capped.rating)::numeric, 2)::float8 ELSE NULL END AS average_rating,
         count(*)::int AS rating_count
       FROM (
         SELECT DISTINCT ON (r.reviewer_id, (r.created_at AT TIME ZONE 'UTC')::date)
           r.rating
         FROM peer_reviews r
         JOIN study_sessions s ON s.id = r.session_id
         WHERE r.recipient_id = $1
           AND s.status = 'ended'
           AND s.counted_duration_seconds >= $2
         ORDER BY r.reviewer_id, (r.created_at AT TIME ZONE 'UTC')::date, r.created_at ASC, r.id ASC
       ) capped
     ) ratings`,
    [userId, MIN_REVIEW_DURATION_SECONDS],
  );
  return reputationSchema.parse(result.rows[0]);
}

export async function loadPublicUserReputation(
  client: PoolClient,
  targetUserId: string,
  viewer: { id: string; role: 'learner' | 'admin' } | null,
): Promise<{ status: 200; body: UserReputation } | { status: 403 | 404; code: 'FORBIDDEN' | 'NOT_FOUND' }> {
  const userResult = await client.query<PublicTargetRow>(
    `SELECT id, display_name, avatar_url, bio, timezone, account_status, deleted_at
     FROM users WHERE id = $1`,
    [targetUserId],
  );
  const target = userResult.rows[0];
  if (!target || target.account_status !== 'active' || target.deleted_at !== null) {
    return { status: 404, code: 'NOT_FOUND' };
  }

  if (viewer && viewer.id !== target.id && viewer.role !== 'admin') {
    const blocked = await client.query(
      `SELECT FROM user_blocks
       WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
      [viewer.id, target.id],
    );
    if (blocked.rowCount) return { status: 403, code: 'FORBIDDEN' };
  }

  const user = publicUserSchema.parse({
    id: target.id,
    display_name: target.display_name,
    avatar_url: target.avatar_url,
    bio: target.bio,
    timezone: target.timezone,
  });
  const reputation = await queryReputation(client, target.id);
  return { status: 200, body: userReputationSchema.parse({ user, reputation }) };
}
