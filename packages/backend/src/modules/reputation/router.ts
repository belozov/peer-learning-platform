import { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { publicUserSchema, userReputationSchema } from '@plp/shared';
import { transaction } from '../../db/index.js';
import { currentUser, sessionHash } from '../auth/router.js';
import { loadPublicUserReputation, queryReputation } from './queries.js';

const uuid = z.string().uuid().toLowerCase();

export function createReputationRouter(pool: Pool) {
  const router = Router();

  router.get('/users/me/reputation', async (req, res) => {
    const hash = sessionHash(req);
    if (!hash) return res.status(401).json({ error: { code: 'UNAUTHENTICATED' } });
    const result = await transaction(pool, async client => {
      const actor = await currentUser(client, hash);
      if (!actor) return null;
      const user = publicUserSchema.parse({
        id: actor.id,
        display_name: actor.display_name,
        avatar_url: actor.avatar_url,
        bio: actor.bio,
        timezone: actor.timezone,
      });
      const reputation = await queryReputation(client, actor.id);
      return userReputationSchema.parse({ user, reputation });
    });
    if (!result) return res.status(401).json({ error: { code: 'UNAUTHENTICATED' } });
    res.json(result);
  });

  router.get('/users/:userId/reputation', async (req, res) => {
    const parsed = uuid.safeParse(req.params.userId);
    if (!parsed.success) return res.status(400).json({ error: { code: 'INVALID_INPUT' } });
    const hash = sessionHash(req);
    const result = await transaction(pool, async client => {
      const actor = await currentUser(client, hash);
      return loadPublicUserReputation(client, parsed.data, actor ? { id: actor.id, role: actor.role } : null);
    });
    if (result.status !== 200) return res.status(result.status).json({ error: { code: result.code } });
    res.json(result.body);
  });

  return router;
}
