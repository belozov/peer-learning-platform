import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { TestContext } from 'node:test';
import type { Pool, PoolClient } from 'pg';
import request from 'supertest';
import { channelSchema, postSchema, selfSchema } from '@plp/shared';
import { createApp } from '../../src/app.js';
import { transaction } from '../../src/db/index.js';

const api = '/api/v1';
const register = api + '/auth/register';
const login = api + '/auth/login';
const logout = api + '/auth/logout';
const me = api + '/users/me';
const home = api + '/home';
const communities = api + '/communities';
const draft = { post_type: 'question', body: 'How do I join two tables?' };

async function waitForBlockedRequest(client: PoolClient) {
  for (let attempt = 0; attempt < 150; attempt++) {
    // pg_stat_activity can retain a snapshot from before the second connection opened.
    const result = await client.query(`SELECT 1 FROM pg_locks
      WHERE NOT granted AND pg_backend_pid() = ANY(pg_blocking_pids(pid))`);
    if (result.rowCount) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.fail('The API did not wait for the concurrent transaction');
}

export async function verifyChannelAccess(t: TestContext, pool: Pool) {
  const app = createApp(pool);
  const visitor = request(app);
  const credentials = { email: 'learner@example.invalid', password: randomUUID() };
  const account = { ...credentials, adult: true, display_name: 'Learner' };
  await t.test('requires 18+ attestation, rejects role injection, invalid JSON and cross-origin writes', async () => {
    await visitor.post(register).send({ ...account, adult: false }).expect(400);
    await visitor.post(register).send({ ...account, role: 'admin' }).expect(400);
    await visitor.post(register).send({ ...account, password: 'я'.repeat(37) }).expect(400);
    await visitor.post(login).type('json').send('{').expect(400, { error: { code: 'INVALID_INPUT' } });
    await visitor.post(register).set('Origin', 'https://other.invalid').send(account).expect(403);
    await visitor.get(me).expect(401);
  });

  const author = request.agent(app);
  const registration = await author.post(register).send(account).expect(201);
  const self = selfSchema.parse(registration.body);
  assert.equal(self.role, 'learner');
  const cookie = registration.get('Set-Cookie')![0]!;
  assert.match(cookie, /HttpOnly/i);
  const original = cookie.split(';')[0]!;
  await t.test('stores bcrypt and attestation, rejects duplicates, revokes logout and restores login', async () => {
    const { rows } = await pool.query(`
      SELECT password_hash LIKE '$2%$12$%' AS hashed, adult_attested_at IS NOT NULL AS adult
      FROM users WHERE id = $1`, [self.id]);
    assert.deepEqual(rows, [{ hashed: true, adult: true }]);
    await author.get(me).expect(200, self);
    await visitor.post(register).send({ ...account, email: account.email.toUpperCase() }).expect(409);
    await author.post(logout).expect(204);
    await visitor.get(me).set('Cookie', original).expect(401);
    await visitor.post(login).send({ ...credentials, password: randomUUID() }).expect(401);
    await author.post(login).send({ ...credentials, email: account.email.toUpperCase() }).expect(200, self);
    await author.get(me).expect(200, self);
  });

  async function learner(name: string) {
    const agent = request.agent(app);
    const result = await agent.post(register).send({
      email: name + '@example.invalid', password: randomUUID(), display_name: name, adult: true,
    }).expect(201);
    return { agent, id: selfSchema.parse(result.body).id };
  }
  const { agent: admin, id: adminId } = await learner('moderator');
  const { agent: peer, id: peerId } = await learner('peer');
  const { agent: outsider, id: outsiderId } = await learner('outsider');
  await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [adminId]);
  const community = { title: 'Databases', slug: 'databases' };
  await author.post(communities).send(community).expect(403);
  const parent = await admin.post(communities).send(community).expect(201);
  const create = communities + '/' + parent.body.id + '/channels';
  const input = { title: 'PostgreSQL', slug: 'postgresql', topic_domain: 'sql' };
  const created = await author.post(create).send(input).expect(201);
  const dto = channelSchema.parse(created.body);
  const channel = api + '/channels/' + dto.id;
  const membership = channel + '/membership';
  const posts = channel + '/posts';

  const publicDto = { ...dto, can_moderate: false };
  await t.test('catalog is public, creation and membership have separate permissions', async () => {
    await visitor.get(channel).expect(200, publicDto);
    await visitor.get(api + '/channels').query({ q: 'pOsTgReS', community_id: parent.body.id })
      .expect(200, { items: [publicDto] });
    await visitor.get(api + '/channels').query({ q: '%' }).expect(200, { items: [] });
    await author.post(create).send(input).expect(409);
    await visitor.put(membership).expect(401);
    await visitor.get(posts).expect(200, { items: [] });
    await author.post(posts).send(draft).expect(403);
    await author.put(membership).expect(200, { ...dto, is_member: true, member_count: 1 });
    await author.put(membership).expect(200, { ...dto, is_member: true, member_count: 1 });
  });

  const publication = await author.post(posts).send(draft).expect(201);
  const post = postSchema.parse(publication.body);
  assert.equal(post.author.id, self.id);
  const path = api + '/posts/' + post.id;
  const queue = channel + '/post-requests';
  await t.test('publication requests stay private until a channel or platform admin approves', async () => {
    await visitor.get(posts).expect(200, { items: [] });
    await visitor.get(queue).expect(401);
    await outsider.get(queue).expect(403);
    await outsider.put(queue + '/' + post.id + '/approve').expect(403);
    await author.get(queue).expect(200, { items: [{ ...post, publication_status: 'pending' }] });
    await admin.get(queue).expect(200, { items: [{ ...post, publication_status: 'pending' }] });
    await author.put(queue + '/' + post.id + '/approve').expect(204);
    await admin.put(queue + '/' + post.id + '/reject').expect(409);
    await visitor.get(posts).expect(200, { items: [post] });
  });
  await t.test('isolates content and persists membership, author rights and one vote across requests', async () => {
    await outsider.get(posts).expect(200, { items: [post] });
    await outsider.post(posts).send(draft).expect(403);
    await outsider.put(path + '/helpful').expect(403);
    assert.deepEqual((await outsider.get(home).expect(200)).body.posts, []);
    await peer.put(membership).expect(200);
    await peer.get(posts).expect(200, { items: [post] });
    await peer.get(home).expect(200, { posts: [post], recommendations: [] });
    await peer.patch(path).send(draft).expect(403);
    await peer.delete(path).expect(403);
    await peer.put(path + '/hidden').expect(403);
    await author.put(path + '/helpful').expect(403);
    for (let vote = 0; vote < 2; vote++) {
      await peer.put(path + '/helpful').expect(200, { ...post, helpful_count: 1 });
    }
    const restarted = request.agent(createApp(pool));
    await restarted.post(login).send(credentials).expect(200);
    await restarted.get(posts).expect(200, { items: [{ ...post, helpful_count: 1 }] });
    await peer.delete(membership).expect(200);
    await peer.get(posts).expect(200, { items: [{ ...post, helpful_count: 1 }] });
    await peer.post(posts).send(draft).expect(403);
    await peer.put(path + '/helpful').expect(403);
    assert.deepEqual((await peer.get(home).expect(200)).body.posts, []);
  });

  await t.test('blocked viewers cannot see or acknowledge a post through another route', async () => {
    await peer.put(membership).expect(200);
    await pool.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)', [self.id, peerId]);
    await peer.get(posts).expect(200, { items: [] });
    await peer.get(home).expect(200, { posts: [], recommendations: [] });
    await peer.put(path + '/helpful').expect(404);
  });

  await t.test('a queued write rechecks membership after concurrent leave', async () => {
    const pending = await transaction(pool, async client => {
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [self.id]);
      await client.query('DELETE FROM channel_memberships WHERE user_id = $1 AND channel_id = $2',
        [self.id, dto.id]);
      const response = author.post(posts).send(draft).then(result => result.status);
      await waitForBlockedRequest(client);
      return { response };
    });
    assert.equal(await pending.response, 403);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM posts WHERE channel_id = $1',
      [dto.id])).rows[0].n, 1);
    await author.patch(path).send(draft).expect(403);
    await author.delete(path).expect(403);
    await author.put(membership).expect(200);
  });

  await t.test('moderation serializes with edits and deletion removes posts from home', async () => {
    const edit = { body: 'Updated question about joins' };
    await author.patch(path).send(edit).expect(200, { ...post, ...edit, helpful_count: 1 });
    await visitor.get(posts).expect(200, { items: [] });
    await admin.put(queue + '/' + post.id + '/approve').expect(204);
    const pending = await transaction(pool, async client => {
      await client.query('UPDATE posts SET is_hidden = true WHERE id = $1', [post.id]);
      const response = author.patch(path).send(draft).then(result => result.status);
      await waitForBlockedRequest(client);
      return { response };
    });
    assert.equal(await pending.response, 404);
    const another = await author.post(posts).send(draft).expect(201);
    await admin.put(api + '/posts/' + another.body.id + '/hidden').expect(204);
    const removable = await author.post(posts).send(draft).expect(201);
    await author.delete(api + '/posts/' + removable.body.id).expect(204);
    const rejected = await author.post(posts).send(draft).expect(201);
    await admin.put(queue + '/' + rejected.body.id + '/reject').expect(204);
    assert.equal((await author.get(queue).expect(200)).body.items[0].publication_status, 'rejected');
    await author.get(home).expect(200, { posts: [], recommendations: [] });
  });

  await t.test('rechecks account state, role and session expiry on the server', async () => {
    await pool.query("UPDATE users SET role = 'learner' WHERE id = $1", [adminId]);
    await admin.post(communities).send(community).expect(403);
    await pool.query("UPDATE users SET account_status = 'suspended' WHERE id = $1", [peerId]);
    await peer.get(home).expect(401);
    await pool.query("UPDATE auth_sessions SET expires_at = now() WHERE user_id = $1", [outsiderId]);
    await outsider.get(me).expect(401);
    await outsider.put(membership).expect(401);
  });
}
