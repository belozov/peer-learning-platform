import { describe, expect, it } from 'vitest';
import {
  mayAccessChannelContent, mayActOnPost, mayCreateChannel, mayCreateCommunity, membershipChange,
} from '../../../src/modules/channels/access.js';
import { changeListing, createListing, managesListing } from '../../../src/modules/listings/policy.js';

const actor = { id: 'student', role: 'learner' } as const;
const outsider = { actor, member: false };
const member = { actor, member: true };
const admin = { actor: { id: 'moderator', role: 'admin' }, member: false } as const;
const draft = {
  startsAt: 1000, durationMinutes: 45, authorLevel: 2, language: 'ru',
  topicTags: ['graphs'], goalCategory: 'practicing_exercises',
} as const;
const listing = { id: 'listing', authorId: actor.id, status: 'open', startsAt: 1000 } as const;

describe('FR-03–05 channel permissions', () => {
  it('reserves community creation for administrators, but allows signed-in channel creators', () => {
    expect(mayCreateCommunity(null)).toBe(false);
    expect(mayCreateCommunity(actor)).toBe(false);
    expect(mayCreateCommunity(admin.actor)).toBe(true);
    expect(mayCreateChannel(null, true)).toBe(false);
    expect(mayCreateChannel(actor, false)).toBe(false);
    expect(mayCreateChannel(outsider.actor, true)).toBe(true);
  });

  it('joins and leaves without duplicate writes', () => {
    expect(membershipChange(outsider, 'join')).toBe('insert');
    expect(membershipChange(member, 'join')).toBe('unchanged');
    expect(membershipChange(member, 'leave')).toBe('delete');
    expect(membershipChange(outsider, 'leave')).toBe('unchanged');
    expect(mayAccessChannelContent(member)).toBe(true);
    expect(mayAccessChannelContent(outsider)).toBe(false);
  });

  it('separates authorship, helpful acknowledgements and moderation', () => {
    expect(mayActOnPost(member, actor.id, 'edit')).toBe(true);
    expect(mayActOnPost(outsider, actor.id, 'edit')).toBe(false);
    expect(mayActOnPost(member, 'other', 'delete')).toBe(false);
    expect(mayActOnPost(member, actor.id, 'acknowledge')).toBe(false);
    expect(mayActOnPost(member, 'other', 'acknowledge')).toBe(true);
    expect(mayActOnPost(member, actor.id, 'hide')).toBe(false);
    expect(mayActOnPost(admin, actor.id, 'hide')).toBe(true);
  });
});

describe('FR-06 listing lifecycle', () => {
  it.each([15, 180])('permits the %i minute boundary', durationMinutes => {
    expect(createListing(member, { ...draft, durationMinutes }, 0, false)).toEqual({ ok: true, value: 'open' });
  });

  it.each([14, 15.5, 181])('rejects duration %i', durationMinutes => {
    expect(createListing(member, { ...draft, durationMinutes }, 0, false)).toMatchObject({ status: 400 });
  });

  it('rejects outsider reads and writes, stale starts, blank topics and conflicts', () => {
    expect(managesListing(outsider, listing)).toBe(false);
    expect(createListing(outsider, draft, 0, false)).toMatchObject({ status: 403 });
    expect(createListing(member, draft, 1000, false)).toMatchObject({ status: 400 });
    expect(createListing(member, { ...draft, topicTags: [' '] }, 0, false)).toMatchObject({ status: 400 });
    expect(createListing(member, draft, 0, true)).toMatchObject({ status: 409, code: 'SCHEDULE_CONFLICT' });
  });

  it('locks core fields after any response, including a withdrawn one', () => {
    expect(changeListing(member, listing, 0, 'edit', false).ok).toBe(true);
    expect(changeListing(member, listing, 0, 'edit', true)).toMatchObject({ status: 409 });
    expect(changeListing(member, listing, 0, 'cancel', true)).toEqual({ ok: true, value: 'cancelled' });
    expect(changeListing(member, { ...listing, status: 'matched' }, 0, 'cancel', true)).toMatchObject({ status: 409 });
    expect(changeListing(member, { ...listing, authorId: 'other' }, 0, 'cancel', true)).toMatchObject({ status: 403 });
  });
});
