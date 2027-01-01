import { Router, type Request, type Response } from 'express';
import { channelSchema, postSchema, type ApiError } from '@plp/shared';
import type { ZodType, ZodTypeDef } from 'zod';
import {
  mayAccessChannelContent, mayActOnPost, mayCreateChannel, mayCreateCommunity,
  mayModerateChannel, membershipChange, type Actor,
} from '../channels/access.js';
import { catalog, feed, home } from '../home/feed.js';
import {
  channelInput, communityInput, communitySchema, postEdit, postInput, searchQuery,
  uuid, type CommunityQueries, type CommunityStore,
} from './store.js';

type ResolveIdentity<T> = (req: Request) => T | null | Promise<T | null>;
type Result = { status: number; body?: unknown };
type Handler = (req: Request, db: CommunityQueries, actor: Actor) => Promise<Result>;

const errors = {
  INVALID_INPUT: 400, UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, STATE_CONFLICT: 409,
} satisfies Partial<Record<ApiError['error']['code'], number>>;

function fail(code: keyof typeof errors): Result {
  return { status: errors[code], body: { error: { code } } };
}

class InvalidInput extends Error {}

function input<T>(schema: ZodType<T, ZodTypeDef, unknown>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new InvalidInput();
  return result.data;
}

export function createCommunityRouter<T>(store: CommunityStore<T>, resolveIdentity: ResolveIdentity<T>) {
  const router = Router();
  function authenticated(handler: Handler) {
    return async (req: Request, res: Response) => {
      const result = await store.run(await resolveIdentity(req), async (db, actor) =>
        actor ? handler(req, db, actor) : fail('UNAUTHENTICATED'));
      res.status(result.status).json(result.body);
    };
  }

  router.get('/communities', async (_req, res) => {
    const rows = await store.run(null, db => db.communities());
    res.json({ items: communitySchema.array().parse(rows) });
  });
  router.get('/channels', async (req, res) => {
    const query = input(searchQuery, req.query);
    const rows = await store.run(await resolveIdentity(req), db => db.channels(query));
    res.json({ items: catalog(rows) });
  });
  router.get('/channels/:id', async (req, res) => {
    const row = await store.run(await resolveIdentity(req), db => db.channel(input(uuid, req.params.id)));
    if (!row) return res.status(404).json(fail('NOT_FOUND').body);
    res.json(channelSchema.parse(row));
  });
  router.post('/communities', authenticated(async (req, db, actor) => {
    if (!mayCreateCommunity(actor)) return fail('FORBIDDEN');
    const row = await db.createCommunity(input(communityInput, req.body));
    if (!row) return fail('STATE_CONFLICT');
    return { status: 201, body: communitySchema.parse(row) };
  }));
  router.post('/communities/:id/channels', authenticated(async (req, db, actor) => {
    const id = input(uuid, req.params.id);
    if (!mayCreateChannel(actor, await db.communityExists(id))) return fail('NOT_FOUND');
    const row = await db.createChannel(id, input(channelInput, req.body));
    if (!row) return fail('STATE_CONFLICT');
    return { status: 201, body: channelSchema.parse(row) };
  }));

  function membership(action: 'join' | 'leave') {
    return authenticated(async (req, db, actor) => {
      const channel = await db.channel(input(uuid, req.params.id));
      if (!channel) return fail('NOT_FOUND');
      const change = membershipChange({ actor, member: channel.is_member }, action);
      const row = change === 'unchanged' ? channel : await db.setMembership(channel.id, change === 'insert');
      return { status: 200, body: channelSchema.parse(row) };
    });
  }
  router.put('/channels/:id/membership', membership('join'));
  router.delete('/channels/:id/membership', membership('leave'));

  router.get('/home', authenticated(async (_req, db) => {
    return { status: 200, body: await home(db) };
  }));
  router.get('/channels/:id/posts', async (req, res) => {
    const id = input(uuid, req.params.id);
    const result = await store.run(await resolveIdentity(req), async db => {
      if (!await db.channel(id)) return fail('NOT_FOUND');
      return { status: 200, body: { items: await feed(db, [id]) } };
    });
    res.status(result.status).json(result.body);
  });
  router.post('/channels/:id/posts', authenticated(channelPosts));

  async function channelPosts(req: Request, db: CommunityQueries, actor: Actor) {
    const channel = await db.channel(input(uuid, req.params.id));
    if (!channel) return fail('NOT_FOUND');
    if (!mayAccessChannelContent({ actor, member: channel.is_member })) return fail('FORBIDDEN');
    const row = await db.createPost(channel.id, input(postInput, req.body));
    return { status: 201, body: postSchema.parse(row) };
  }

  router.get('/channels/:id/post-requests', authenticated(async (req, db, actor) => {
    const channel = await db.channel(input(uuid, req.params.id));
    if (!channel) return fail('NOT_FOUND');
    const moderator = mayModerateChannel({ actor, member: channel.is_member, canModerate: channel.can_moderate });
    if (!channel.is_member && !moderator) return fail('FORBIDDEN');
    return { status: 200, body: { items: await db.postRequests(channel.id, moderator) } };
  }));

  for (const decision of ['approve', 'reject'] as const) {
    router.put('/channels/:id/post-requests/:postId/' + decision, authenticated(async (req, db, actor) => {
      const channelId = input(uuid, req.params.id);
      const channel = await db.channel(channelId);
      if (!channel) return fail('NOT_FOUND');
      if (!mayModerateChannel({ actor, member: channel.is_member, canModerate: channel.can_moderate })) return fail('FORBIDDEN');
      const ok = await db.decidePost(channelId, input(uuid, req.params.postId), decision === 'approve');
      return ok ? { status: 204 } : fail('STATE_CONFLICT');
    }));
  }

  function postAction(action: 'edit' | 'delete' | 'hide' | 'acknowledge') {
    return authenticated(async (req, db, actor) => {
      const post = await db.post(input(uuid, req.params.id), action === 'hide' && actor.role === 'admin', action === 'delete');
      if (!post) return fail('NOT_FOUND');
      const channel = await db.channel(post.channel_id);
      if (!channel) return fail('NOT_FOUND');
      const viewer = { actor, member: channel.is_member, canModerate: channel.can_moderate };
      if (!mayActOnPost(viewer, post.author.id, action)) return fail('FORBIDDEN');
      if (action === 'delete' || action === 'hide') {
        await db.removePost(post.id, action);
        return { status: 204 };
      } else {
        const row = action === 'edit'
          ? await db.editPost(post.id, input(postEdit, req.body))
          : await db.acknowledge(post.id);
        return { status: 200, body: postSchema.parse(row) };
      }
    });
  }
  router.patch('/posts/:id', postAction('edit'));
  router.delete('/posts/:id', postAction('delete'));
  router.put('/posts/:id/hidden', postAction('hide'));
  router.put('/posts/:id/helpful', postAction('acknowledge'));
  router.use((err: unknown, _req: Request, res: Response, next: (err: unknown) => void) => {
    if (err instanceof InvalidInput) return res.status(400).json(fail('INVALID_INPUT').body);
    next(err);
  });
  return router;
}
