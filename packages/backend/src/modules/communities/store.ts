import { channelSchema, postSchema, type Channel, type ChannelPost } from '@plp/shared';
import { z } from 'zod';
import type { Actor } from '../channels/access.js';

export const uuid = z.string().uuid().transform(value => value.toLowerCase());
export const communityInput = z.object({
  title: channelSchema.shape.title.max(128),
  slug: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  description: channelSchema.shape.description.default(null),
}).strict();
export const communitySchema = communityInput.extend({ id: uuid });
export const channelInput = communityInput.extend({
  topic_domain: channelSchema.shape.topic_domain.max(64),
});
export const searchQuery = z.object({
  q: z.string().trim().optional(),
  community_id: uuid.optional(),
}).strict();
export const postInput = postSchema.pick({ post_type: true, body: true }).extend({
  external_links: postSchema.shape.external_links.default([]),
});
export const postEdit = postInput.partial().refine(data => Object.keys(data).length > 0);

export type Community = z.infer<typeof communitySchema>;
export type ChannelQuery = z.infer<typeof searchQuery>;
export type NewChannel = z.infer<typeof channelInput>;
export type NewPost = z.infer<typeof postInput>;
export type PostRequest = ChannelPost & { publication_status: 'pending' | 'rejected' };

// Resolve the viewer under the same lock used for membership changes and protected actions.
export interface CommunityStore<Identity = Actor> {
  run<T>(identity: Identity | null, action: (db: CommunityQueries, actor: Actor | null) => Promise<T>): Promise<T>;
}

export interface CommunityQueries {
  communities(): Promise<Community[]>;
  communityExists(id: string): Promise<boolean>;
  // null means a title/slug uniqueness conflict.
  createCommunity(input: Omit<Community, 'id'>): Promise<Community | null>;
  createChannel(communityId: string, input: NewChannel): Promise<Channel | null>;
  // Literal substring of title, slug, or topic domain, case insensitive.
  channels(query: ChannelQuery): Promise<Channel[]>;
  channel(id: string): Promise<Channel | null>;
  setMembership(channelId: string, joined: boolean): Promise<Channel>;
  // Only published, visible posts. Feed callers supply subscribed channels.
  posts(channelIds: string[]): Promise<ChannelPost[]>;
  postRequests(channelId: string, moderator: boolean): Promise<PostRequest[]>;
  decidePost(channelId: string, id: string, approved: boolean): Promise<boolean>;
  post(id: string, moderation: boolean, includeOwnRequest?: boolean): Promise<ChannelPost | null>;
  createPost(channelId: string, input: NewPost): Promise<ChannelPost>;
  editPost(id: string, changes: Partial<NewPost>): Promise<ChannelPost>;
  removePost(id: string, action: 'delete' | 'hide'): Promise<void>;
  acknowledge(id: string): Promise<ChannelPost>;
}
