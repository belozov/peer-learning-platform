import { channelSchema, postSchema, type Channel, type ChannelPost } from '@plp/shared';
import { z } from 'zod';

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

// Bind all reads and writes to one server-resolved viewer. For B2, serialize
// membership changes against protected actions on the same user inside the transaction.
export interface CommunityStore {
  run<T>(viewerId: string | null, action: (db: CommunityQueries) => Promise<T>): Promise<T>;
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
  // Only visible posts in these subscribed channels. Never include hidden/deleted rows.
  posts(channelIds: string[]): Promise<ChannelPost[]>;
  post(id: string): Promise<ChannelPost | null>;
  createPost(channelId: string, input: NewPost): Promise<ChannelPost>;
  editPost(id: string, changes: Partial<NewPost>): Promise<ChannelPost>;
  removePost(id: string, action: 'delete' | 'hide'): Promise<void>;
  acknowledge(id: string): Promise<ChannelPost>;
}
