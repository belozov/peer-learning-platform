import { channelSchema, postSchema, type Channel, type ChannelPost } from '@plp/shared';
import type { CommunityQueries } from '../communities/store.js';

export function catalog(channels: Channel[]) {
  return channelSchema.array().parse(channels).sort((a, b) =>
    b.member_count - a.member_count || a.title.localeCompare(b.title, 'en') || a.id.localeCompare(b.id));
}

export async function feed(db: CommunityQueries, channelIds: string[]) {
  const allowed = new Set(channelIds);
  const rows = await db.posts(channelIds);
  return postSchema.array().parse(rows.filter(row => allowed.has(row.channel_id))).sort((a, b) =>
    b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));
}

export async function home(db: CommunityQueries): Promise<{
  posts: ChannelPost[];
  recommendations: Channel[];
}> {
  const channels = await db.channels({});
  const joined = channels.filter(channel => channel.is_member).map(channel => channel.id);
  if (!joined.length) return { posts: [], recommendations: catalog(channels) };
  return { posts: await feed(db, joined), recommendations: [] };
}
