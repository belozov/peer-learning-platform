import { z } from 'zod';

const id = z.string().uuid();
const utc = z.string().datetime({ precision: 3 });
const text = z.string().trim().min(1);
const webLink = z.string().url().regex(/^https?:\/\//i);
const timezone = text.max(64).refine(value => {
  if (/^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, 'Unknown time zone');
const language = z.string().regex(/^[a-z]{2,3}$/);
const level = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const tags = z.array(text).transform(values => [...new Set(values)]);

export const goalSchema = z.enum([
  'understanding_concept', 'practicing_exercises', 'preparing_assessment', 'completing_project',
]);
export const publicUserSchema = z.object({
  id, display_name: text.max(100), avatar_url: webLink.max(500).nullable(),
  bio: z.string().nullable(), timezone,
}).strict();
export const selfSchema = publicUserSchema.extend({
  email: z.string().email(), role: z.enum(['learner', 'admin']), privacy_show_partners: z.boolean(),
});
export const preferenceSchema = z.object({
  topic: text, topic_tags: tags, knowledge_level: level, goal_category: goalSchema,
  spoken_languages: z.array(language).min(1),
}).strict();
export const availabilitySchema = z.object({ starts_at: utc, ends_at: utc }).strict()
  .refine(slot => slot.starts_at < slot.ends_at, 'Expected a positive UTC interval');

export const channelSchema = z.object({
  id, community_id: id, title: text, description: z.string().nullable(), topic_domain: text,
  member_count: z.number().int().nonnegative(), is_member: z.boolean(),
}).strict();
export const postSchema = z.object({
  id, channel_id: id, author: publicUserSchema,
  post_type: z.enum(['question', 'explanation', 'material', 'progress']),
  body: text.min(10).max(5000), external_links: z.array(webLink),
  helpful_count: z.number().int().nonnegative(), created_at: utc,
}).strict();

export const listingSchema = z.object({
  id, channel_id: id, author_id: id, topic_tags: tags.refine(values => values.length > 0),
  goal_category: goalSchema, goal_details: z.string().nullable(), author_level: level,
  language, scheduled_start_time: utc, duration_minutes: z.number().int().min(15).max(180),
  status: z.enum(['open', 'matched', 'closed', 'cancelled']), created_at: utc,
}).strict();
export const responseStatusSchema = z.enum(['pending', 'withdrawn', 'accepted', 'declined']);
export const responseSchema = z.object({
  id, listing_id: id, respondent_id: id, status: responseStatusSchema, notes: z.string().nullable(),
}).strict();
/** Internal ranking and evaluation values. */
export const compatibilitySchema = z.union([
  z.object({
    score: z.number().min(0).max(100), T: z.number().min(0).max(1),
    G: z.union([z.literal(0), z.literal(1)]),
    L: z.union([z.literal(0), z.literal(0.5), z.literal(1)]),
  }).strict(),
  z.object({ score: z.null(), reason: z.literal('MISSING_PREFERENCES') }).strict(),
]);
export const compatibilityExplanationSchema = z.object({
  topics: z.enum(['identical', 'partial', 'none']),
  goal: z.enum(['shared', 'different']),
  level: z.enum(['same', 'adjacent', 'two_apart']),
}).strict();
const sort = z.enum(['compatibility', 'chronological']);
export const listingQuerySchema = z.object({ sort, cursor: text.optional() }).strict();
export const listingCardSchema = z.object({
  listing: listingSchema.extend({ status: z.literal('open') }), author: publicUserSchema,
  compatibility: compatibilityExplanationSchema.nullable(), recommended: z.boolean(),
  response_status: responseStatusSchema.nullable(),
  can_respond: z.boolean(),
}).strict().refine(card => card.author.id === card.listing.author_id, 'Unexpected author');
export const listingPageSchema = z.object({
  items: z.array(listingCardSchema), next_cursor: text.nullable(), sort,
}).strict().refine(page => page.items.every((item, index) =>
  page.sort === 'chronological'
    ? !item.recommended
    : item.compatibility !== null && (!item.recommended || index === 0)),
  'A recommendation can only appear first in a ranked feed with complete preferences');

export const apiErrorSchema = z.object({
  error: z.object({ code: z.enum([
    'INVALID_INPUT', 'INVALID_LISTING', 'NOT_ELIGIBLE',
    'CANNOT_RESPOND_TO_OWN_LISTING', 'UNAUTHENTICATED', 'FORBIDDEN',
    'NOT_FOUND', 'SCHEDULE_CONFLICT', 'STATE_CONFLICT', 'OUTCOME_VERSION_CONFLICT',
  ]) }).strict(),
}).strict();

export type PublicUser = z.infer<typeof publicUserSchema>;
export type Self = z.infer<typeof selfSchema>;
export type Preference = z.infer<typeof preferenceSchema>;
export type Availability = z.infer<typeof availabilitySchema>;
export type Channel = z.infer<typeof channelSchema>;
export type ChannelPost = z.infer<typeof postSchema>;
export type StudyListing = z.infer<typeof listingSchema>;
export type ListingResponse = z.infer<typeof responseSchema>;
export type Compatibility = z.infer<typeof compatibilitySchema>;
export type CompatibilityExplanation = z.infer<typeof compatibilityExplanationSchema>;
export type ListingQuery = z.infer<typeof listingQuerySchema>;
export type ListingCard = z.infer<typeof listingCardSchema>;
export type ListingPage = z.infer<typeof listingPageSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
