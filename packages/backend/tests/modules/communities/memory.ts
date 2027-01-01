import { randomUUID } from 'node:crypto';
import type { Channel, ChannelPost, PublicUser } from '@plp/shared';
import type {
  Community, CommunityQueries, CommunityStore, NewChannel,
} from '../../../src/modules/communities/store.js';

// Sequential HTTP test fixture. Database locks and rollback belong to B2.
export function memoryStore(users: PublicUser[]): CommunityStore {
  const communities: Community[] = [];
  const channels: (NewChannel & { id: string; community_id: string; members: Set<string>; admins: Set<string> })[] = [];
  const posts = new Map<string, ChannelPost>();
  const hidden = new Set<string>();
  const deleted = new Set<string>();
  const requests = new Map<string, 'pending' | 'rejected'>();
  const votes = new Map<string, Set<string>>();

  function queries(viewerId: string | null, viewerRole: 'learner' | 'admin' | null): CommunityQueries {
    function user() {
      const found = users.find(u => u.id === viewerId);
      if (!found) throw new Error('Missing authenticated user');
      return found;
    }
    function project(row: typeof channels[number]): Channel {
      const { members, admins, slug, ...dto } = row;
      return {
        ...dto,
        is_member: viewerId !== null && members.has(viewerId),
        member_count: members.size,
        can_moderate: viewerId !== null && (viewerRole === 'admin' || admins.has(viewerId)),
      };
    }
    function visible(id: string) {
      return !deleted.has(id) && !hidden.has(id);
    }
    return {
      async communities() { return communities; },
      async communityExists(id) { return communities.some(row => row.id === id); },
      async createCommunity(input) {
        if (communities.some(row => row.title === input.title || row.slug === input.slug)) return null;
        const row = { ...input, id: randomUUID() };
        communities.push(row);
        return row;
      },
      async createChannel(community_id, input) {
        if (channels.some(row => row.community_id === community_id && row.slug === input.slug)) return null;
        const admins = new Set<string>(viewerId ? [viewerId] : []);
        const row = { ...input, id: randomUUID(), community_id, members: new Set<string>(), admins };
        channels.push(row);
        return project(row);
      },
      async channels({ q, community_id }) {
        const term = q?.toLowerCase() ?? '';
        return channels.filter(row =>
          (!community_id || row.community_id === community_id) &&
          [row.title, row.slug, row.topic_domain].some(value => value.toLowerCase().includes(term))
        ).map(project);
      },
      async channel(id) {
        const row = channels.find(item => item.id === id);
        return row ? project(row) : null;
      },
      async setMembership(id, joined) {
        const row = channels.find(item => item.id === id)!;
        if (joined) row.members.add(user().id);
        else row.members.delete(user().id);
        return project(row);
      },
      async posts(ids) {
        return [...posts.values()].filter(row => ids.includes(row.channel_id) && visible(row.id) && !requests.has(row.id));
      },
      async postRequests(channel, moderator) {
        return [...posts.values()].flatMap(row => {
          const status = requests.get(row.id);
          return row.channel_id === channel && visible(row.id) && status &&
            (row.author.id === viewerId || (moderator && status === 'pending')) ? [{ ...row, publication_status: status }] : [];
        });
      },
      async decidePost(channel, id, approved) {
        if (!visible(id) || requests.get(id) !== 'pending' || posts.get(id)?.channel_id !== channel) return false;
        if (approved) requests.delete(id);
        else requests.set(id, 'rejected');
        return true;
      },
      async post(id, moderation, includeOwnRequest) {
        const row = posts.get(id);
        return visible(id) && row &&
          (!requests.has(id) || moderation || (includeOwnRequest && row.author.id === viewerId)) ? row : null;
      },
      async createPost(channel_id, input) {
        const row = {
          ...input, channel_id, id: randomUUID(), author: user(), helpful_count: 0,
          created_at: new Date(Date.UTC(2027, 0, 1, 0, 0, posts.size)).toISOString(),
        };
        posts.set(row.id, row);
        requests.set(row.id, 'pending');
        votes.set(row.id, new Set());
        return row;
      },
      async editPost(id, changes) {
        requests.set(id, 'pending');
        return Object.assign(posts.get(id)!, changes);
      },
      async removePost(id, action) { (action === 'hide' ? hidden : deleted).add(id); },
      async acknowledge(id) {
        const row = posts.get(id)!;
        row.helpful_count = votes.get(id)!.add(user().id).size;
        return row;
      },
    };
  }
  return { run: (actor, action) => action(queries(actor?.id ?? null, actor?.role ?? null), actor) };
}
