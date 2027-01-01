import type { Pool, PoolClient } from 'pg';
import type { Channel, ChannelPost } from '@plp/shared';
import { transaction } from '../../db/index.js';
import { currentUser } from '../auth/router.js';
import type { Community, CommunityQueries, CommunityStore, PostRequest } from './store.js';

export function postgresCommunityStore(pool: Pool): CommunityStore<Buffer> {
  return {
    run(identity, action) {
      return transaction(pool, async client => {
        const user = await currentUser(client, identity);
        const actor = user && { id: user.id, role: user.role };
        return action(queries(client, actor?.id ?? null), actor);
      });
    },
  };
}

const channelFields = `
  SELECT c.id, c.community_id, c.title, c.description, c.topic_domain,
    (SELECT count(*)::int FROM channel_memberships WHERE channel_id = c.id) AS member_count,
    EXISTS (SELECT FROM channel_memberships WHERE channel_id = c.id AND user_id = $1) AS is_member,
    ($1::uuid IS NOT NULL AND (
      EXISTS (SELECT FROM users WHERE id = $1 AND role = 'admin') OR
      EXISTS (SELECT FROM channel_admins WHERE channel_id = c.id AND user_id = $1)
    )) AS can_moderate
  FROM channels c`;

const visiblePosts = (extra = '') => `
  SELECT ${extra}p.id, p.channel_id, p.post_type, p.body, p.external_links,
    to_char(p.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at,
    json_build_object('id', u.id, 'display_name', u.display_name,
      'avatar_url', u.avatar_url, 'bio', u.bio, 'timezone', u.timezone) AS author,
    (SELECT count(*)::int FROM post_acknowledgements WHERE post_id = p.id) AS helpful_count
  FROM posts p JOIN users u ON u.id = p.author_id
  WHERE NOT p.is_hidden AND p.deleted_at IS NULL`;

const unblocked = `
  NOT EXISTS (SELECT FROM user_blocks
    WHERE (blocker_id = $1 AND blocked_id = p.author_id)
       OR (blocked_id = $1 AND blocker_id = p.author_id))`;

function queries(client: PoolClient, viewerId: string | null): CommunityQueries {
  async function channel(id: string) {
    const result = await client.query<Channel>(channelFields + ' WHERE c.id = $2', [viewerId, id]);
    return result.rows[0] ?? null;
  }

  // Post actions share this lock so an edit cannot restore a hidden or deleted post.
  async function post(id: string, moderation = false, includeOwnRequest = false) {
    const result = await client.query<ChannelPost>(
      visiblePosts() + ` AND p.id = $2 AND (p.publication_status = 'published' OR ($4 AND p.author_id = $1) OR $3)
        AND ($3 OR ${unblocked}) FOR UPDATE OF p`, [viewerId, id, moderation, includeOwnRequest]);
    return result.rows[0] ?? null;
  }

  async function updatedPost(id: string) {
    const row = await post(id, false, true);
    if (!row) throw new Error('Post unavailable after write');
    return row;
  }

  return {
    async communities() {
      return (await client.query<Community>(
        'SELECT id, title, slug, description FROM communities ORDER BY title, id')).rows;
    },
    async communityExists(id) {
      return (await client.query('SELECT FROM communities WHERE id = $1 FOR KEY SHARE', [id])).rowCount === 1;
    },
    async createCommunity({ title, slug, description }) {
      const result = await client.query<Community>(`
        INSERT INTO communities (title, slug, description, created_by_id) VALUES ($1, $2, $3, $4)
        ON CONFLICT DO NOTHING RETURNING id, title, slug, description`, [title, slug, description, viewerId]);
      return result.rows[0] ?? null;
    },
    async createChannel(communityId, { title, slug, description, topic_domain }) {
      const result = await client.query<{ id: string }>(`
        INSERT INTO channels (community_id, title, slug, description, topic_domain, created_by_id)
        VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING RETURNING id`,
        [communityId, title, slug, description, topic_domain, viewerId]);
      if (!result.rows[0]) return null;
      if (viewerId) {
        await client.query(`
          INSERT INTO channel_admins (channel_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [result.rows[0].id, viewerId]);
      }
      return channel(result.rows[0].id);
    },
    async channels({ q, community_id }) {
      const result = await client.query<Channel>(channelFields + `
        WHERE ($2::uuid IS NULL OR c.community_id = $2)
          AND (strpos(lower(c.title), lower($3)) > 0 OR strpos(lower(c.slug), lower($3)) > 0
            OR strpos(lower(c.topic_domain), lower($3)) > 0)`, [viewerId, community_id, q ?? '']);
      return result.rows;
    },
    channel,
    async setMembership(id, joined) {
      if (joined) {
        await client.query(`INSERT INTO channel_memberships (user_id, channel_id)
          VALUES ($1, $2) ON CONFLICT DO NOTHING`, [viewerId, id]);
      } else {
        await client.query('DELETE FROM channel_memberships WHERE user_id = $1 AND channel_id = $2',
          [viewerId, id]);
      }
      const row = await channel(id);
      if (!row) throw new Error('Channel unavailable after membership change');
      return row;
    },
    async posts(ids) {
      const result = await client.query<ChannelPost>(visiblePosts() + `
        AND p.channel_id = ANY($2::uuid[]) AND ${unblocked}
        AND p.publication_status = 'published'`,
        [viewerId, ids]);
      return result.rows;
    },
    async postRequests(id, moderator) {
      return (await client.query<PostRequest>(visiblePosts('p.publication_status, ') + `
        AND p.channel_id = $2 AND (
          (p.author_id = $1 AND p.publication_status IN ('pending', 'rejected')) OR
          ($3 AND p.publication_status = 'pending')
        ) ORDER BY p.created_at, p.id`, [viewerId, id, moderator])).rows;
    },
    async decidePost(channelId, id, approved) {
      return (await client.query(`UPDATE posts SET publication_status = $3, updated_at = now()
        WHERE channel_id = $1 AND id = $2 AND publication_status = 'pending'
          AND NOT is_hidden AND deleted_at IS NULL`, [channelId, id, approved ? 'published' : 'rejected'])).rowCount === 1;
    },
    post,
    async createPost(channelId, { post_type, body, external_links }) {
      const result = await client.query<{ id: string }>(`
        INSERT INTO posts (channel_id, author_id, post_type, body, external_links, publication_status)
        VALUES ($1, $2, $3, $4, $5, 'pending') RETURNING id`, [channelId, viewerId, post_type, body, external_links]);
      return updatedPost(result.rows[0]!.id);
    },
    async editPost(id, { post_type, body, external_links }) {
      await client.query(`
        UPDATE posts SET post_type = coalesce($2, post_type), body = coalesce($3, body),
          external_links = coalesce($4, external_links), publication_status = 'pending', updated_at = now() WHERE id = $1`,
        [id, post_type, body, external_links]);
      return updatedPost(id);
    },
    async removePost(id, action) {
      const assignment = action === 'hide' ? 'is_hidden = true' : 'deleted_at = now()';
      await client.query(`UPDATE posts SET ${assignment}, updated_at = now() WHERE id = $1`, [id]);
    },
    async acknowledge(id) {
      await client.query(`
        INSERT INTO post_acknowledgements (user_id, post_id)
        VALUES ($1, $2) ON CONFLICT DO NOTHING`, [viewerId, id]);
      return updatedPost(id);
    },
  };
}
