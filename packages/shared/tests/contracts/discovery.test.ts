import { describe, expect, it } from 'vitest';
import {
  apiErrorSchema, availabilitySchema, channelSchema, listingPageSchema, listingQuerySchema,
  listingSchema, preferenceSchema, publicUserSchema, selfSchema,
} from '../../src/index.js';

const author = {
  id: '00000000-0000-4000-8000-000000000002', display_name: 'Daniyar',
  timezone: 'Asia/Almaty', bio: null, avatar_url: null,
};
const channel = {
  id: '00000000-0000-4000-8000-000000000003',
  community_id: '00000000-0000-4000-8000-000000000004',
  title: 'Flutter', description: null, topic_domain: 'flutter', member_count: 2, is_member: true, can_moderate: false,
};
const listing = {
  id: '00000000-0000-4000-8000-000000000005', channel_id: channel.id, author_id: author.id,
  topic_tags: ['bloc', 'flutter'], goal_category: 'completing_project', goal_details: 'Sign-in flow',
  author_level: 3, language: 'ru', scheduled_start_time: '2027-01-15T14:00:00.000Z',
  duration_minutes: 45, status: 'open', created_at: '2027-01-01T12:00:00.000Z',
};
const card = {
  listing, author, compatibility: { topics: 'identical', goal: 'shared', level: 'adjacent' },
  recommended: true,
  response_status: null, can_respond: true,
};
const page = { items: [card], sort: 'compatibility', next_cursor: null };

describe('discovery wire contracts', () => {
  it('parses a member result with a snapshot level and no private fields', () => {
    expect(channelSchema.parse(channel)).toEqual(channel);
    expect(listingQuerySchema.parse({ sort: page.sort })).toEqual({ sort: page.sort });
    expect(listingPageSchema.parse(page)).toEqual(page);
    expect(listingPageSchema.safeParse({ ...page, items: [{ ...card, author: { ...author, id: channel.id } }] }).success).toBe(false);
    const withScore = { ...card, compatibility: { ...card.compatibility, score: 87.5 } };
    expect(listingPageSchema.safeParse({ ...page, items: [withScore] }).success).toBe(false);
  });

  it('keeps self data, raw records and forbidden responses distinct', () => {
    const self = { ...author, role: 'learner', email: 'test@example.org', privacy_show_partners: false };
    expect(selfSchema.parse(self)).toEqual(self);
    expect(publicUserSchema.safeParse(self).success).toBe(false);
    expect(selfSchema.safeParse({ ...self, password_hash: 'excluded' }).success).toBe(false);
    expect(publicUserSchema.safeParse({ ...author, timezone: 'Bad/Zone' }).success).toBe(false);
    const denied = { error: { code: 'FORBIDDEN' } };
    expect(apiErrorSchema.parse(denied)).toEqual(denied);
    expect(apiErrorSchema.safeParse({ ...denied, items: [card] }).success).toBe(false);
  });

  it('accepts missing tags only in preferences and omits recommendations in chronological order', () => {
    const preference = { topic: 'flutter', topic_tags: [], knowledge_level: 2,
      spoken_languages: ['ru'], goal_category: listing.goal_category };
    expect(preferenceSchema.parse(preference)).toEqual(preference);
    expect(listingSchema.safeParse({ ...listing, topic_tags: [] }).success).toBe(false);
    const items = [{ ...card, compatibility: null, recommended: false }];
    expect(listingPageSchema.safeParse({ ...page, items }).success).toBe(false);
    expect(listingPageSchema.safeParse({ ...page, sort: 'chronological' }).success).toBe(false);
    expect(listingPageSchema.safeParse({ ...page, items: [{ ...card, recommended: false }, card] }).success).toBe(false);
    expect(listingPageSchema.parse({ ...page, items, sort: 'chronological' }).items).toEqual(items);
  });

  it('rejects invalid intervals, durations, unrecognized goals and local timestamps', () => {
    const starts_at = listing.scheduled_start_time;
    expect(availabilitySchema.safeParse({ starts_at, ends_at: starts_at }).success).toBe(false);
    expect(availabilitySchema.safeParse({ starts_at, ends_at: '2027-01-15T14:45:00.000Z' }).success).toBe(true);
    for (const bad of [{ duration_minutes: 14 }, { duration_minutes: 181 },
      { scheduled_start_time: starts_at.slice(0, -1) }, { goal_category: 'code_review' }]) {
      expect(listingSchema.safeParse({ ...listing, ...bad }).success).toBe(false);
    }
  });
});
