import { describe, it, expect } from 'vitest';
import {
  DAILY_STUDY_ALLOWANCE_SECONDS,
  MIN_REVIEW_DURATION_SECONDS,
  RECONNECT_GRACE_SECONDS,
} from '../src/index.js';

describe('@plp/shared workspace setup', () => {
  it('exports canonical platform constants matching specification', () => {
    expect(DAILY_STUDY_ALLOWANCE_SECONDS).toBe(10800);
    expect(MIN_REVIEW_DURATION_SECONDS).toBe(300);
    expect(RECONNECT_GRACE_SECONDS).toBe(60);
  });
});
