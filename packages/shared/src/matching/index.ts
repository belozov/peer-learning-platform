import { availabilitySchema, preferenceSchema } from '../contracts/index.js';
import type { Availability, Compatibility, ListingQuery, Preference, StudyListing } from '../contracts/index.js';

type Viewer = Partial<Pick<Preference, 'topic_tags' | 'knowledge_level' | 'goal_category'>> | null | undefined;
type Subject = Pick<StudyListing, 'topic_tags' | 'author_level' | 'goal_category'>;
type Candidate = Subject & Pick<StudyListing, 'id' | 'scheduled_start_time' | 'created_at'>;
const scoringFields = preferenceSchema.pick({ topic_tags: true, knowledge_level: true, goal_category: true });
const weights = { T: 40, G: 35, L: 25 } as const;

function prepare(viewer: Viewer) {
  const result = scoringFields.safeParse({
    topic_tags: viewer?.topic_tags,
    knowledge_level: viewer?.knowledge_level,
    goal_category: viewer?.goal_category,
  });
  if (!result.success || !result.data.topic_tags.length) return null;
  return { ...result.data, tags: new Set(result.data.topic_tags) };
}

function score(viewer: ReturnType<typeof prepare>, listing: Subject): Compatibility {
  if (!viewer || !listing.topic_tags.length || !listing.author_level || !listing.goal_category) {
    return { score: null, reason: 'MISSING_PREFERENCES' };
  }
  const topics = new Set(listing.topic_tags);
  let common = 0;
  for (const tag of topics) if (viewer.tags.has(tag)) common++;
  const T = common / (viewer.tags.size + topics.size - common);
  const G = viewer.goal_category === listing.goal_category ? 1 : 0;
  const gap = Math.abs(viewer.knowledge_level - listing.author_level);
  const L = gap === 0 ? 1 : gap === 1 ? 0.5 : 0;
  return { T, G, L, score: weights.T * T + weights.G * G + weights.L * L };
}

/** Use the preference for the channel's topic and the level saved on the listing. */
export function calculateCompatibility(viewer: Viewer, listing: Subject): Compatibility {
  return score(prepare(viewer), listing);
}

/** Qualitative factors for the product UI. */
export function explainCompatibility(value: Compatibility) {
  if (value.score === null) return null;
  const { T, G, L } = value;
  return {
    topics: T === 1 ? 'identical' : T === 0 ? 'none' : 'partial',
    goal: G === 1 ? 'shared' : 'different',
    level: L === 1 ? 'same' : L === 0.5 ? 'adjacent' : 'two_apart',
  } as const;
}

/** Canonical UTC timestamps with milliseconds sort lexically. Merge [start, end) slots in one pass. */
export function isIntervalCoveredByAvailability(
  interval: Availability, slots: readonly Availability[] | null | undefined,
): boolean {
  if (!slots?.length || !availabilitySchema.safeParse(interval).success) return false;
  const ordered = slots.filter(slot => availabilitySchema.safeParse(slot).success)
    .sort((a, b) => compare(a.starts_at, b.starts_at));
  let coveredUntil = interval.starts_at;
  for (const slot of ordered) {
    if (slot.starts_at > coveredUntil) return false;
    if (slot.ends_at > coveredUntil) coveredUntil = slot.ends_at;
    if (coveredUntil >= interval.ends_at) return true;
  }
  return false;
}

function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Call after authorization and strict eligibility, before pagination. Never widen or shrink the pool. */
export function rankEligibleListings<T extends Candidate>(
  viewer: Viewer, listings: readonly T[], requested: ListingQuery['sort'],
) {
  const prepared = prepare(viewer);
  const items = listings.map(listing => ({ listing, compatibility: score(prepared, listing) }));
  const sort = prepared && items.every(item => item.compatibility.score !== null)
    ? requested : 'chronological';
  items.sort((a, b) => {
    const left = a.listing;
    const right = b.listing;
    if (sort === 'compatibility' && a.compatibility.score !== null && b.compatibility.score !== null) {
      return b.compatibility.score - a.compatibility.score
        || compare(left.scheduled_start_time, right.scheduled_start_time)
        || compare(left.id, right.id);
    }
    return compare(right.created_at, left.created_at) || compare(left.id, right.id);
  });
  const recommendedListingId = sort === 'compatibility' ? items[0]?.listing.id ?? null : null;
  return { sort, items, recommendedListingId };
}
