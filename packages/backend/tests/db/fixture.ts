import type { PoolClient } from 'pg';

const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
export const [viewer, author, channel, community, listing, outsider] =
  [id(1), id(2), id(3), id(4), id(5), id(6)] as const;

export async function seed(client: PoolClient) {
  for (const user of [viewer, author, outsider]) {
    await client.query(`INSERT INTO users (id, display_name, email, password_hash, role)
      VALUES ($1, $2, $3, 'disabled', $4) ON CONFLICT (id) DO NOTHING`,
      [user, 'Fixture ' + user.slice(-1), user + '@example.invalid', user === outsider ? 'admin' : 'learner']);
  }
  await client.query(`INSERT INTO communities (id, title, slug, created_by_id)
    VALUES ($1, 'Computer Science', 'cs', $2) ON CONFLICT (id) DO NOTHING`, [community, outsider]);
  await client.query(`INSERT INTO channels (id, community_id, title, slug, topic_domain, created_by_id)
    VALUES ($1, $2, 'Flutter', 'flutter', 'flutter', $3) ON CONFLICT (id) DO NOTHING`, [channel, community, author]);
  for (const user of [viewer, author]) {
    await client.query(`INSERT INTO channel_memberships (user_id, channel_id)
      VALUES ($1, $2) ON CONFLICT (user_id, channel_id) DO NOTHING`, [user, channel]);
  }
  await client.query(`INSERT INTO study_listings (id, channel_id, author_id, topic_tags, goal_category,
    author_level, language, scheduled_start_time, duration_minutes)
    VALUES ($1,$2,$3,'{bloc,flutter}','completing_project',3,'ru','2027-01-15 14:00Z',45)
    ON CONFLICT (id) DO NOTHING`, [listing, channel, author]);
}
