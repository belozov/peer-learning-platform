import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { channelSchema, postSchema } from '@plp/shared';
import { createCommunityRouter } from '../../../src/modules/communities/router.js';
import type { Actor } from '../../../src/modules/channels/access.js';
import { memoryStore } from './memory.js';

const admin: Actor = { role: 'admin', id: randomUUID() };
const author: Actor = { role: 'learner', id: randomUUID() };
const peer: Actor = { role: 'learner', id: randomUUID() };
const community = { title: 'Computer Science', slug: 'cs' };
const channel = { title: 'Flutter', topic_domain: 'mobile', slug: 'flutter' };
const draft = { post_type: 'question', body: 'How does BLoC work?' };
const prefix = '/api/v1';

function fixture() {
  const users = [admin, author, peer].map(({ id }, index) => ({
    id, display_name: 'Student ' + index, avatar_url: null, bio: null, timezone: 'Asia/Almaty',
  }));
  const store = memoryStore(users);
  return (actor: Actor | null) => {
    const app = express();
    app.use(express.json());
    app.use(prefix, createCommunityRouter(store, () => actor));
    return request(app);
  };
}

async function setup() {
  const as = fixture();
  const created = await as(admin).post(prefix + '/communities').send(community).expect(201);
  const create = prefix + '/communities/' + created.body.id + '/channels';
  const result = await as(author).post(create).send(channel).expect(201);
  const dto = channelSchema.parse(result.body);
  const path = prefix + '/channels/' + dto.id;
  return { as, create, dto, path, join: path + '/membership', posts: path + '/posts' };
}

describe('community and channel catalog', () => {
  it('derives role and identity from the session and enforces the parent and uniqueness rules', async () => {
    const { as, create, dto } = await setup();
    const communities = prefix + '/communities';
    await as(null).post(communities).send(community).expect(401, { error: { code: 'UNAUTHENTICATED' } });
    await as(peer).post(communities).send({ ...community, role: 'admin' }).expect(403);
    await as(admin).post(communities).send(community).expect(409);
    await as(null).post(create).send(channel).expect(401);
    await as(peer).post(communities + '/' + randomUUID() + '/channels').send(channel).expect(404);
    await as(peer).post(create).send(channel).expect(409, { error: { code: 'STATE_CONFLICT' } });
    await as(peer).post(create).send({ ...channel, is_member: true }).expect(400);
    expect(dto).toMatchObject({ is_member: false, member_count: 0 });
    await as(null).get(communities).expect(200, {
      items: [{ ...community, id: dto.community_id, description: null }],
    });
  });

  it('searches public metadata and personalizes membership without exposing members', async () => {
    const { as, dto, join, path } = await setup();
    const publicDto = { ...dto, can_moderate: false };
    for (let attempt = 0; attempt < 2; attempt++) {
      await as(peer).put(join).expect(200, { ...publicDto, is_member: true, member_count: 1 });
    }
    await as(null).get(path).expect(200, { ...publicDto, member_count: 1 });
    const channels = prefix + '/channels';
    await as(null).get(channels).query({ q: ' MoBiLe ', community_id: dto.community_id })
      .expect(200, { items: [{ ...publicDto, member_count: 1 }] });
    await as(peer).get(channels).query({ community_id: randomUUID() }).expect(200, { items: [] });
    await as(null).get(channels).query({ q: '%' }).expect(200, { items: [] });
    await as(peer).get(channels).query({ community_id: 'bad' }).expect(400);
    await as(null).put(join).expect(401);
  });
});

describe('channel posts and home', () => {
  it('shows published posts to visitors and checks membership on writes and the home feed', async () => {
    const { as, path, posts, join, dto } = await setup();
    await as(null).get(prefix + '/home').expect(401);
    await as(null).get(posts).expect(200, { items: [] });
    await as(author).post(posts).send(draft).expect(403, { error: { code: 'FORBIDDEN' } });
    await as(author).put(join).expect(200);
    const { body } = await as(author).post(posts).send(draft).expect(201);
    await as(admin).put(path + '/post-requests/' + body.id + '/approve').expect(204);
    const post = prefix + '/posts/' + body.id;
    await as(peer).put(join).expect(200);
    await as(peer).delete(join).expect(200);
    await as(peer).put(post + '/helpful').expect(403);
    await as(author).delete(join).expect(200, dto);
    await as(author).delete(join).expect(200, dto);
    await as(author).get(posts).expect(200, { items: [body] });
    await as(author).post(posts).send(draft).expect(403);
    await as(author).patch(post).send(draft).expect(403);
    await as(author).delete(post).expect(403);
    await as(author).get(prefix + '/home').expect(200, { posts: [], recommendations: [dto] });
  });

  it('validates categories, body, authorship and links on publish and edit', async () => {
    const { as, path: channelPath, posts, join } = await setup();
    await as(author).put(join).expect(200);
    for (const invalid of [
      { body: draft.body }, { ...draft, post_type: 'ad' }, { ...draft, body: '123456789 ' },
      { ...draft, body: 'a'.repeat(5001) }, { ...draft, author_id: peer.id },
      { ...draft, external_links: ['javascript:alert(1)'] },
    ]) {
      await as(author).post(posts).send(invalid).expect(400, { error: { code: 'INVALID_INPUT' } });
    }
    for (const post_type of ['question', 'explanation', 'material', 'progress']) {
      const input = { post_type, body: '1234567890', external_links: ['https://example.org'] };
      const result = await as(author).post(posts).send(input).expect(201);
      const post = postSchema.parse(result.body);
      await as(admin).put(channelPath + '/post-requests/' + post.id + '/approve').expect(204);
      expect(post).toMatchObject({ ...input, author: { id: author.id }, helpful_count: 0 });
      const path = prefix + '/posts/' + post.id;
      await as(author).patch(path).send({}).expect(400);
      await as(author).patch(path).send({ body: 'short' }).expect(400);
      await as(author).patch(path).send({ body: draft.body }).expect(200, { ...post, body: draft.body });
    }
  });

  it('allows one helpful vote per other member, author deletion and admin moderation', async () => {
    const { as, path, posts, join } = await setup();
    await as(author).put(join).expect(200);
    await as(peer).put(join).expect(200);
    const { body } = await as(author).post(posts).send(draft).expect(201);
    await as(admin).put(path + '/post-requests/' + body.id + '/approve').expect(204);
    const post = prefix + '/posts/' + body.id;
    await as(author).put(post + '/helpful').expect(403);
    await as(peer).patch(post).send(draft).expect(403);
    await as(peer).delete(post).expect(403);
    await as(peer).put(post + '/hidden').expect(403);
    await as(peer).put(post + '/helpful').expect(200, { ...body, helpful_count: 1 });
    await as(peer).put(post + '/helpful').expect(200, { ...body, helpful_count: 1 });
    await as(admin).put(post + '/hidden').expect(204);
    await as(peer).put(post + '/helpful').expect(404);
    const other = await as(author).post(posts).send(draft).expect(201);
    await as(author).delete(prefix + '/posts/' + other.body.id).expect(204);
    await as(peer).get(posts).expect(200, { items: [] });
    await as(peer).get(prefix + '/home').expect(200, { posts: [], recommendations: [] });
  });

  it('recommends popular channels to newcomers then merges only subscribed posts newest first', async () => {
    const { as, path, create, posts, join, dto } = await setup();
    const { body: other } = await as(peer).post(create).send({ ...channel, title: 'A', slug: 'a' }).expect(201);
    const second = prefix + '/channels/' + other.id;
    const home = prefix + '/home';
    await as(author).put(join).expect(200);
    const first = await as(author).post(posts).send(draft).expect(201);
    await as(admin).put(path + '/post-requests/' + first.body.id + '/approve').expect(204);
    await as(peer).get(home).expect(200, { posts: [], recommendations: [{ ...dto, can_moderate: false, member_count: 1 }, other] });
    await as(peer).put(second + '/membership').expect(200);
    await as(peer).get(home).expect(200, { posts: [], recommendations: [] });
    const latest = await as(peer).post(second + '/posts').send(draft).expect(201);
    await as(admin).put(second + '/post-requests/' + latest.body.id + '/approve').expect(204);
    await as(peer).put(join).expect(200);
    await as(peer).get(home).expect(200, { posts: [latest.body, first.body], recommendations: [] });
    await as(peer).delete(join).expect(200);
    await as(peer).get(home).expect(200, { posts: [latest.body], recommendations: [] });
  });

  it('lets a channel admin moderate requests only in their own channel', async () => {
    const { as, path, create, posts, join } = await setup();
    const { body: peerChannel } = await as(peer).post(create).send({ ...channel, title: 'Rust', slug: 'rust' }).expect(201);
    expect(peerChannel.can_moderate).toBe(true);
    await as(peer).put(join).expect(200);
    const submitted = await as(peer).post(posts).send(draft).expect(201);
    await as(peer).put(path + '/post-requests/' + submitted.body.id + '/approve').expect(403);
    const queue = await as(author).get(path + '/post-requests').expect(200);
    expect(queue.body.items).toHaveLength(1);
    await as(author).put(path + '/post-requests/' + submitted.body.id + '/approve').expect(204);
    const rejected = await as(peer).post(posts).send(draft).expect(201);
    await as(author).put(path + '/post-requests/' + rejected.body.id + '/reject').expect(204);
    const published = await as(null).get(posts).expect(200);
    expect(published.body.items.map((item: { id: string }) => item.id)).toEqual([submitted.body.id]);
  });
});
