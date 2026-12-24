/**
 * Automated Verification Test Suite for Peer Learning Platform Prototype
 * Tests actual application controller (app.js) against Astra Correction Package 2 & 3,
 * verifying the 20 Consolidated Invariants and canonical specification fixtures.
 */

const assert = require('assert');
const path = require('path');

// Direct import of actual application controller (Priority 4: No test-only copy!)
const PLP = require(path.join(__dirname, 'app.js'));

console.log('================================================================');
console.log('RUNNING PROTOTYPE AUTOMATED VERIFICATION SUITE');
console.log('Application Controller: prototype/app.js (UMD module)');
console.log('Student: Zhumirov Bekzat (SE-2416) | Supervisor: Aigerim Kydyrbekova');
console.log('================================================================\n');

let passedTests = 0;
let totalTests = 0;

function runTest(testName, fn) {
  totalTests++;
  try {
    fn();
    console.log(`[PASS] Test ${totalTests}: ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`[FAIL] Test ${totalTests}: ${testName}`);
    console.error(`       Error: ${err.message}\n`);
    console.error(err.stack);
  }
}

// ----------------------------------------------------------------------------
// TEST 1: Canonical Compatibility Formula (Fixture M-01) & Format (Score: X / 100)
// ----------------------------------------------------------------------------
runTest('Compatibility Formula Exactness & Format (Fixture M-01: 60.8 / 100)', () => {
  const viewer = {
    id: 'u-viewer',
    topic_tags: ['derivatives', 'limits'],
    knowledge_level: 'beginner', // level 1
    study_goal: 'concept_mastery'
  };

  const listing = {
    id: 'list-m01',
    topic_tags: ['derivatives', 'integrals'],
    author_level: 'intermediate', // level 2 (diff = 1 -> L = 0.5)
    study_goal: 'concept_mastery'
  };

  const res = PLP.calculateCompatibility(viewer, listing);
  assert.strictEqual(res.eligibleForScoring, true);

  // T = 1/3 (0.3333...), G = 1.0, L = 0.5
  // Score = 100 * (0.40 * (1/3) + 0.35 * 1.0 + 0.25 * 0.5) = 60.833... -> 60.8 / 100
  assert.strictEqual(res.displayScore, '60.8 / 100', 'Score must be formatted as 60.8 / 100 (never percentage)');
  assert.strictEqual(res.unroundedScore.toFixed(4), '60.8333');
  assert.strictEqual(res.matchedTags.length, 1);
  assert.strictEqual(res.matchedTags[0], 'derivatives');
});

// ----------------------------------------------------------------------------
// TEST 2: Invariant #10: Missing Preferences Disable Scoring (Eve Fallback)
// ----------------------------------------------------------------------------
runTest('Invariant #10: Missing Preferences Suppress Scoring Without Invented Values', () => {
  const eve = PLP.store.users['u-eve'];
  const listing = PLP.store.studyListings[0];

  const res = PLP.calculateCompatibility(eve, listing);
  assert.strictEqual(res.eligibleForScoring, false);
  assert.strictEqual(res.unroundedScore, null);
  assert.strictEqual(res.displayScore, 'N/A');
  assert.strictEqual(res.explanation.includes('missing'), true);
});

// ----------------------------------------------------------------------------
// TEST 3: Channel Membership Gating (Priority 1)
// ----------------------------------------------------------------------------
runTest('Priority 1: Channel Membership Gating & Join/Leave Interactions', () => {
  // Eve is not initially in chan-algo
  assert.strictEqual(PLP.isChannelMember('chan-algo', 'u-eve'), false);

  // Discover listings as Eve -> Locked (empty eligible listings)
  const lockedListings = PLP.filterEligibleListings(PLP.store.studyListings, 'u-eve', 'chan-algo');
  assert.strictEqual(lockedListings.length, 0, 'Non-members must not see listings in locked channel');

  // Eve joins channel
  const joinRes = PLP.joinChannel('chan-algo', 'u-eve');
  assert.strictEqual(joinRes, true);
  assert.strictEqual(PLP.isChannelMember('chan-algo', 'u-eve'), true);

  // Now listings are visible
  const unlockedListings = PLP.filterEligibleListings(PLP.store.studyListings, 'u-eve', 'chan-algo');
  assert.strictEqual(unlockedListings.length > 0, true, 'Joining channel unlocks listing discovery');

  // Eve leaves channel
  PLP.leaveChannel('chan-algo', 'u-eve');
  assert.strictEqual(PLP.isChannelMember('chan-algo', 'u-eve'), false);
});

// ----------------------------------------------------------------------------
// TEST 4: Strict Listing Validation (Priority 1 & 2)
// ----------------------------------------------------------------------------
runTest('Priority 1: Strict Listing Validation (Future Start, Positive Duration, Language, Author Level)', () => {
  // Ensure Alice is a member
  PLP.joinChannel('chan-algo', 'u-alice');

  // 1. Missing author level
  const invalid1 = PLP.validateAndCreateListing({
    channel_id: 'chan-algo',
    title: 'Test Listing',
    topic_tags: ['python'],
    author_level: null,
    language: 'en',
    starts_at: '2026-10-25T14:00:00Z',
    ends_at: '2026-10-25T15:00:00Z'
  }, 'u-alice');
  assert.strictEqual(invalid1.success, false);
  assert.strictEqual(invalid1.error.includes('author knowledge level'), true);

  // 2. Start in the past relative to demo clock (demo clock is 2026-10-20)
  const invalid2 = PLP.validateAndCreateListing({
    channel_id: 'chan-algo',
    title: 'Past Listing',
    topic_tags: ['python'],
    author_level: 'intermediate',
    language: 'en',
    starts_at: '2020-01-01T10:00:00Z',
    ends_at: '2020-01-01T11:00:00Z'
  }, 'u-alice');
  assert.strictEqual(invalid2.success, false);
  assert.strictEqual(invalid2.error.includes('future'), true);

  // 3. End before start
  const invalid3 = PLP.validateAndCreateListing({
    channel_id: 'chan-algo',
    title: 'Inverted Times',
    topic_tags: ['python'],
    author_level: 'intermediate',
    language: 'en',
    starts_at: '2026-10-25T15:00:00Z',
    ends_at: '2026-10-25T14:00:00Z'
  }, 'u-alice');
  assert.strictEqual(invalid3.success, false);
  assert.strictEqual(invalid3.error.includes('after start'), true);

  // 4. Duration too short (<15m)
  const invalid4 = PLP.validateAndCreateListing({
    channel_id: 'chan-algo',
    title: 'Too Short',
    topic_tags: ['python'],
    author_level: 'intermediate',
    language: 'en',
    starts_at: '2026-10-25T14:00:00Z',
    ends_at: '2026-10-25T14:05:00Z' // 5 min
  }, 'u-alice');
  assert.strictEqual(invalid4.success, false);
  assert.strictEqual(invalid4.error.includes('15 and 180 minutes'), true);

  // 5. Valid listing
  const valid = PLP.validateAndCreateListing({
    channel_id: 'chan-algo',
    title: 'Valid Graph Traversal Session',
    topic_tags: ['graphs', 'python'],
    author_level: 'intermediate',
    language: 'en',
    starts_at: '2026-10-25T14:00:00Z',
    ends_at: '2026-10-25T15:00:00Z'
  }, 'u-alice');
  assert.strictEqual(valid.success, true);
  assert.strictEqual(valid.listing.author_level, 'intermediate');
});

// ----------------------------------------------------------------------------
// TEST 5: Response Row Reuse (Invariant #8 & Fixture R-01)
// ----------------------------------------------------------------------------
runTest('Invariant #8 & Fixture R-01: Response Row Reuse on Withdrawal (UNIQUE(listing_id, respondent_id))', () => {
  PLP.joinChannel('chan-algo', 'u-bob');
  const listingId = 'list-101';

  // 1. Initial response
  const r1 = PLP.submitListingResponse(listingId, 'u-bob', '2026-10-25 14:00 UTC', 'First response message');
  assert.strictEqual(r1.success, true);
  assert.strictEqual(r1.reused, false);
  const respId = r1.response.id;

  // 2. Withdraw
  const w = PLP.withdrawResponse(respId, 'u-bob');
  assert.strictEqual(w.success, true);
  assert.strictEqual(w.response.status, 'withdrawn');

  // 3. Re-respond -> Must reuse the exact same row!
  const r2 = PLP.submitListingResponse(listingId, 'u-bob', '2026-10-25 14:00 UTC', 'Re-responding with updated notes');
  assert.strictEqual(r2.success, true);
  assert.strictEqual(r2.reused, true, 'Must reuse existing response row');
  assert.strictEqual(r2.response.id, respId, 'Row ID must be preserved');
  assert.strictEqual(r2.response.status, 'pending');
});

// ----------------------------------------------------------------------------
// TEST 6: Acceptance Creates Scheduled Session & Participant Start (Priority 1)
// ----------------------------------------------------------------------------
runTest('Priority 1 & Invariant #5: Acceptance Creates Scheduled Session (Not Immediately Active)', () => {
  const listing = PLP.store.studyListings.find(l => l.id === 'list-101');
  const response = PLP.store.listingResponses.find(r => r.listing_id === 'list-101' && r.respondent_id === 'u-bob');
  assert.strictEqual(Boolean(response), true);

  // Author Alice accepts Bob's response
  const accRes = PLP.acceptResponse(response.id, 'u-alice');
  assert.strictEqual(accRes.success, true);
  const session = accRes.session;

  // Session must be in SCHEDULED state
  assert.strictEqual(session.status, 'scheduled', 'Session must be created in scheduled state');
  assert.strictEqual(session.counted_duration_seconds, 0);

  // Attempting to start session before scheduled start time should fail
  const earlyStart = PLP.startSessionAsParticipant(session.id, 'u-alice');
  assert.strictEqual(earlyStart.success, false);
  assert.strictEqual(earlyStart.error.includes('before scheduled start'), true);

  // Advance demo clock to scheduled start
  PLP.advanceDemoClockTo(session.starts_at);

  // First participant (Alice) checks in -> recorded, waits for partner Bob before activating
  const validStartA = PLP.startSessionAsParticipant(session.id, 'u-alice');
  assert.strictEqual(validStartA.success, true);
  assert.strictEqual(validStartA.waitingForPartner, true);
  assert.strictEqual(Boolean(session.checkins['u-alice']), true);
  assert.strictEqual(session.status, 'scheduled', 'Single check-in must wait for partner before activating');

  // Second participant (Bob) checks in within 10-minute arrival window -> session activates
  const validStartB = PLP.startSessionAsParticipant(session.id, 'u-bob');
  assert.strictEqual(validStartB.success, true);
  assert.strictEqual(validStartB.waitingForPartner, false);
  assert.strictEqual(Boolean(session.checkins['u-bob']), true);
  assert.strictEqual(session.status, 'active', 'Bilateral check-in transitions session to active');
  assert.strictEqual(PLP.store.sessionOutcomes.some(o => o.session_id === session.id), true, 'Outcome draft initialized');
});

// ----------------------------------------------------------------------------
// TEST 7: Outsider Persona Permissions & Privacy Guard (Priority 2)
// ----------------------------------------------------------------------------
runTest('Priority 2: Outsider Persona Cannot Interfere with Private Session', () => {
  const session = PLP.store.studySessions.find(s => s.user_a_id === 'u-alice' && s.user_b_id === 'u-bob');
  assert.strictEqual(Boolean(session), true);

  // Eve is an outsider to Alice-Bob session
  // 1. Eve attempts to send chat message
  const chatRes = PLP.sendChatMessage(session.id, 'u-eve', 'Intruder message');
  assert.strictEqual(chatRes.success, false);
  assert.strictEqual(chatRes.error.includes('Unauthorized'), true);

  // 2. Eve attempts to update outcome draft
  const editRes = PLP.updateOutcomeDraft(session.id, 'Hacked outcome', ['malicious'], 'u-eve', 1);
  assert.strictEqual(editRes.success, false);
  assert.strictEqual(editRes.error.includes('Unauthorized'), true);

  // 3. Eve attempts to approve outcome
  const appRes = PLP.approveOutcomeVersion(session.id, 1, 'u-eve');
  assert.strictEqual(appRes.success, false);
  assert.strictEqual(appRes.error.includes('Unauthorized'), true);

  // 4. Eve attempts to submit review
  const revRes = PLP.submitSessionReview(session.id, 'u-eve', 5, 'Fake review');
  assert.strictEqual(revRes.success, false);
  assert.strictEqual(revRes.error.includes('Unauthorized'), true);
});

// ----------------------------------------------------------------------------
// TEST 8: Canonical Fixture A-01 (Exact-Midnight Exhaustion)
// ----------------------------------------------------------------------------
runTest('Canonical Fixture A-01: Exact-Midnight Exhaustion (900s Day 1, None on Day 2)', () => {
  const s = PLP.runFixtureA01();
  assert.strictEqual(s.status, 'ended');
  assert.strictEqual(s.end_reason, 'allowance_exhaustion');
  assert.strictEqual(s.counted_duration_seconds, 900);
});

// ----------------------------------------------------------------------------
// TEST 9: Canonical Fixtures A-02 & A-03 (Midnight Split & Scheduled End)
// ----------------------------------------------------------------------------
runTest('Canonical Fixtures A-02 & A-03: Across-Midnight Split (2,700s) & Midnight Scheduled End', () => {
  // A-02: 900s Day 1 + 1,800s Day 2 = 2,700s
  const a02 = PLP.runFixtureA02();
  assert.strictEqual(a02.counted_duration_seconds, 2700);
  assert.strictEqual(a02.end_reason, 'scheduled_end');

  // Verify atomic ledger rows for A-02 (2 dates per participant)
  const a02Ledgers = PLP.store.usageLedgers.filter(l => l.session_id === a02.id);
  assert.strictEqual(a02Ledgers.length, 4);
  const day1 = a02Ledgers.filter(l => l.utc_date === '2026-10-24');
  const day2 = a02Ledgers.filter(l => l.utc_date === '2026-10-25');
  assert.strictEqual(day1.length, 2);
  assert.strictEqual(day1[0].counted_seconds, 900);
  assert.strictEqual(day2.length, 2);
  assert.strictEqual(day2[0].counted_seconds, 1800);

  // A-03: Reaches scheduled end at midnight (900s)
  const a03 = PLP.runFixtureA03();
  assert.strictEqual(a03.counted_duration_seconds, 900);
  assert.strictEqual(a03.end_reason, 'scheduled_end');
});

// ----------------------------------------------------------------------------
// TEST 10: Canonical Fixture A-04 (End / Exhaustion Tie Rule)
// ----------------------------------------------------------------------------
runTest('Canonical Fixture A-04: End / Exhaustion Tie Priority Rule (allowance_exhaustion wins)', () => {
  const a04 = PLP.runFixtureA04();
  assert.strictEqual(a04.counted_duration_seconds, 900);
  assert.strictEqual(a04.end_reason, 'allowance_exhaustion', 'Under tie rule, allowance_exhaustion takes precedence');
});

// ----------------------------------------------------------------------------
// TEST 11: Fixture A-06 & S-01 (31s Session & Review Gate)
// ----------------------------------------------------------------------------
runTest('Canonical Fixtures A-06 & S-01: 31-Second Session & Review Eligibility Gate', () => {
  const a06 = PLP.runFixtureA06();
  assert.strictEqual(a06.counted_duration_seconds, 31, 'Duration must be exact integer seconds (no rounding to 60s)');
  assert.strictEqual(a06.end_reason, 'manual_exit');

  // Review under S-01 should be locked (31 < 300)
  const reviewAttempt = PLP.submitSessionReview(a06.id, 'u-alice', 5, 'Great short check-in');
  assert.strictEqual(reviewAttempt.success, false);
  assert.strictEqual(reviewAttempt.error.includes('300 seconds'), true);
});

// ----------------------------------------------------------------------------
// TEST 12: Invariant #17 & Fixtures O-01..O-03: Version-Safe Collaborative Outcomes
// ----------------------------------------------------------------------------
runTest('Invariant #17 & Fixtures O-01..O-03: Version-Safe Collaborative Outcomes & 409 Conflict', () => {
  const session = PLP.store.studySessions.find(s => s.user_a_id === 'u-alice' && s.user_b_id === 'u-bob');
  const outcome = PLP.store.sessionOutcomes.find(o => o.session_id === session.id);
  assert.strictEqual(Boolean(outcome), true);

  // Bob approves v1 -> Mutually confirmed
  const appBobV1 = PLP.approveOutcomeVersion(session.id, outcome.version, 'u-bob');
  assert.strictEqual(appBobV1.success, true);
  const appAliceV1 = PLP.approveOutcomeVersion(session.id, outcome.version, 'u-alice');
  assert.strictEqual(appAliceV1.success, true);
  assert.strictEqual(appAliceV1.isMutuallyConfirmed, true);

  // Alice edits with expected v1 -> Becomes v2, Bob approval invalidated
  const editV2 = PLP.updateOutcomeDraft(session.id, 'Updated v2 summary', ['algorithms'], 'u-alice', outcome.version);
  assert.strictEqual(editV2.success, true);
  assert.strictEqual(outcome.version, 2);
  assert.strictEqual(outcome.approved_version_b, null, 'Partner approval must be invalidated');

  // Bob attempts to approve stale v1 -> Must reject with 409 OUTCOME_VERSION_CONFLICT
  const staleApp = PLP.approveOutcomeVersion(session.id, 1, 'u-bob');
  assert.strictEqual(staleApp.success, false);
  assert.strictEqual(staleApp.status, 409);
  assert.strictEqual(staleApp.error.includes('409 OUTCOME_VERSION_CONFLICT'), true);

  // Stale edit check: Alice attempts to edit using stale expected v1 -> 409
  const staleEdit = PLP.updateOutcomeDraft(session.id, 'Stale edit', ['graphs'], 'u-alice', 1);
  assert.strictEqual(staleEdit.success, false);
  assert.strictEqual(staleEdit.status, 409);

  // Bob approves current v2 -> Mutually confirmed
  const appBobV2 = PLP.approveOutcomeVersion(session.id, 2, 'u-bob');
  assert.strictEqual(appBobV2.success, true);
  assert.strictEqual(appBobV2.isMutuallyConfirmed, true);
});

// ----------------------------------------------------------------------------
// TEST 13: Invariants #18 & #19: Exact 5 Terminal Reasons & Blocking Guard
// ----------------------------------------------------------------------------
runTest('Invariants #18 & #19: Exact 5 Terminal Reasons & Blocking Guard', () => {
  const EXACT_5 = new Set([
    'manual_exit',
    'scheduled_end',
    'allowance_exhaustion',
    'connection_interruption',
    'blocked'
  ]);

  // Check every ended session in the store
  PLP.store.studySessions.forEach(s => {
    if (s.status === 'ended') {
      assert.strictEqual(EXACT_5.has(s.end_reason), true, `End reason '${s.end_reason}' must be one of exact 5`);
    }
  });

  // Block participants on active session
  const testSess = {
    id: 'sess-block-test',
    user_a_id: 'u-alice',
    user_b_id: 'u-bob',
    status: 'active',
    counted_duration_seconds: 100
  };
  PLP.reconcileAccounting(testSess, 0, 'blocked');
  assert.strictEqual(testSess.status, 'ended');
  assert.strictEqual(testSess.end_reason, 'blocked');
});

// ----------------------------------------------------------------------------
// TEST 14: Review Regression — Strict Candidate Eligibility (Self, Bilateral Conflict, Availability, Language)
// ----------------------------------------------------------------------------
runTest('Review Regression 1: Self-Exclusion, Bilateral Collisions, Dated Availability & Language Gates', () => {
  // Reset to clean initial state
  const fresh = PLP.createInitialState();
  Object.keys(PLP.store).forEach(k => { delete PLP.store[k]; });
  Object.assign(PLP.store, fresh);

  const alice = PLP.store.users['u-alice'];
  alice.languages = ['en'];
  alice.availability = [
    { starts_at: '2026-10-25T16:00:00Z', ends_at: '2026-10-25T17:00:00Z' }
  ];

  // 1. With English + 16:00..17:00 UTC availability and no conflicts:
  // Alice's own list-101 (14:00..15:00, author u-alice) must be excluded; only Bob's list-102 qualifies in BOTH sort modes.
  const compatFeed1 = PLP.getCandidateFeed('u-alice', 'chan-algo', 'compatibility');
  const chronoFeed1 = PLP.getCandidateFeed('u-alice', 'chan-algo', 'chronological');
  assert.deepStrictEqual(compatFeed1.items.map(i => i.listing.id), ['list-102']);
  assert.deepStrictEqual(chronoFeed1.items.map(i => i.listing.id), ['list-102']);

  // Even if Alice is available during her own list-101 (14:00..17:00), self-exclusion keeps list-101 out of candidate feeds
  alice.availability = [
    { starts_at: '2026-10-25T14:00:00Z', ends_at: '2026-10-25T17:00:00Z' }
  ];
  assert.deepStrictEqual(PLP.getCandidateFeed('u-alice', 'chan-algo', 'compatibility').items.map(i => i.listing.id), ['list-102']);

  // 2. End availability at 16:59 -> incomplete interval coverage -> zero candidates in both sort modes
  alice.availability = [
    { starts_at: '2026-10-25T16:00:00Z', ends_at: '2026-10-25T16:59:00Z' }
  ];
  assert.strictEqual(PLP.getCandidateFeed('u-alice', 'chan-algo', 'compatibility').items.length, 0);
  assert.strictEqual(PLP.getCandidateFeed('u-alice', 'chan-algo', 'chronological').items.length, 0);

  // 3. Adjacent split availability slots [16:00..16:30) U [16:30..17:00) merge cleanly to cover [16:00..17:00)
  alice.availability = [
    { starts_at: '2026-10-25T16:00:00Z', ends_at: '2026-10-25T16:30:00Z' },
    { starts_at: '2026-10-25T16:30:00Z', ends_at: '2026-10-25T17:00:00Z' }
  ];
  assert.deepStrictEqual(PLP.getCandidateFeed('u-alice', 'chan-algo', 'compatibility').items.map(i => i.listing.id), ['list-102']);

  // 4. Empty or missing availability / languages must never bypass strict filtering
  alice.availability = [];
  assert.strictEqual(PLP.filterEligibleListings(PLP.store.studyListings, 'u-alice', 'chan-algo').length, 0);
  alice.availability = [{ starts_at: '2026-10-25T16:00:00Z', ends_at: '2026-10-25T17:00:00Z' }];
  alice.languages = [];
  assert.strictEqual(PLP.filterEligibleListings(PLP.store.studyListings, 'u-alice', 'chan-algo').length, 0);
  alice.languages = null;
  assert.strictEqual(PLP.filterEligibleListings(PLP.store.studyListings, 'u-alice', 'chan-algo').length, 0);

  // Restore full hour & English
  alice.languages = ['en'];
  alice.availability = [{ starts_at: '2026-10-25T16:00:00Z', ends_at: '2026-10-25T17:00:00Z' }];

  // 5. Adjacent non-overlapping booking for Bob [15:00..16:00) is allowed under half-open interval semantics
  PLP.store.studySessions.push({
    id: 'sess-bob-adjacent',
    listing_id: 'list-adj',
    user_a_id: 'u-bob',
    user_b_id: 'u-carol',
    channel_id: 'chan-algo',
    starts_at: '2026-10-25T15:00:00Z',
    ends_at: '2026-10-25T16:00:00Z',
    status: 'scheduled',
    end_reason: null,
    counted_duration_seconds: 0,
    created_at: '2026-10-20T12:00:00Z'
  });
  assert.deepStrictEqual(PLP.getCandidateFeed('u-alice', 'chan-algo', 'compatibility').items.map(i => i.listing.id), ['list-102']);

  // 6. Conflicting scheduled session for Bob with Carol at [16:00..17:00) excludes Bob in BOTH sort modes
  PLP.store.studySessions.push({
    id: 'sess-bob-conflict',
    listing_id: 'list-conf',
    user_a_id: 'u-bob',
    user_b_id: 'u-carol',
    channel_id: 'chan-algo',
    starts_at: '2026-10-25T16:00:00Z',
    ends_at: '2026-10-25T17:00:00Z',
    status: 'scheduled',
    end_reason: null,
    counted_duration_seconds: 0,
    created_at: '2026-10-20T12:00:00Z'
  });
  assert.strictEqual(PLP.getCandidateFeed('u-alice', 'chan-algo', 'compatibility').items.length, 0);
  assert.strictEqual(PLP.getCandidateFeed('u-alice', 'chan-algo', 'chronological').items.length, 0);
});

// ----------------------------------------------------------------------------
// TEST 15: Review Regression — 20-Listing Study Dataset, Moderate Band (67.5), Goal Validity & Monotonic Timer
// ----------------------------------------------------------------------------
runTest('Review Regression 2: 20-Listing Study Dataset, Order Isolation, Goal Validity & Monotonic Timer', () => {
  const ds = PLP.loadEvaluationStudyDataset({ scenario: 'scenario-algo-exam', chronoPlacement: 'late', resetTelemetry: true });
  assert.strictEqual(ds.totalSeededListings, 20, 'Must seed 20 controlled study listings across 2 scenarios');

  const compatA = PLP.getCandidateFeed('u-study', 'chan-algo', 'compatibility');
  const chronoA = PLP.getCandidateFeed('u-study', 'chan-algo', 'chronological');

  // Identical 10 eligible listings in both conditions, differing ONLY in display order
  assert.strictEqual(compatA.items.length, 10);
  assert.strictEqual(chronoA.items.length, 10);
  assert.deepStrictEqual(
    compatA.items.map(i => i.listing.id).slice().sort(),
    chronoA.items.map(i => i.listing.id).slice().sort(),
    'Candidate sets must be identical across Compatibility and Chronological conditions'
  );
  assert.notDeepStrictEqual(
    compatA.items.map(i => i.listing.id),
    chronoA.items.map(i => i.listing.id),
    'Display order must differ meaningfully between Compatibility and Chronological conditions'
  );

  // Verify corrected Moderate score band example (T=0.50, G=1.0, L=0.5 -> 67.5 / 100)
  const modItem = compatA.items.find(i => i.listing.id === 'study-a02');
  assert.strictEqual(modItem.compat.displayScore, '67.5 / 100');

  // Verify valid-choice definition requires goal agreement (G === 1.0), T >= 0.50, L >= 0.50, and 45m duration
  const studyViewer = PLP.store.users['u-study'];
  const validTop = PLP.store.studyListings.find(l => l.id === 'study-a01'); // 100.0, 45m, exam_prep
  const validMod = PLP.store.studyListings.find(l => l.id === 'study-a02'); // 67.5, 45m, exam_prep
  const wrongGoal = PLP.store.studyListings.find(l => l.id === 'study-a04'); // T=1, L=1, 45m, but concept_mastery (G=0)
  const wrongDur = PLP.store.studyListings.find(l => l.id === 'study-a03'); // T=1, G=1, L=0.5, but 60m

  assert.strictEqual(PLP.isValidStudyChoice(studyViewer, validTop, 45), true);
  assert.strictEqual(PLP.isValidStudyChoice(studyViewer, validMod, 45), true);
  assert.strictEqual(PLP.isValidStudyChoice(studyViewer, wrongGoal, 45), false, 'Wrong study goal must NOT count as valid');
  assert.strictEqual(PLP.isValidStudyChoice(studyViewer, wrongDur, 45), false, '60-minute listing must NOT count for 45-minute task');

  // Verify monotonic timer telemetry is independent of demoClock advancement
  PLP.startStudySelectionTrial({
    participantCode: 'P-07',
    scenarioId: 'scenario-algo-exam',
    condition: 'chronological',
    channelId: 'chan-algo',
    viewerId: 'u-study',
    requiredDurationMinutes: 45
  });
  // Advancing demoClock by +3h (to 17:00 UTC) expires the 14:00-14:45 prepared session as no_show,
  // while leaving the real monotonic selection timer untouched (< 5s).
  PLP.advanceDemoClock(10800);
  PLP.openResponseModal('study-a01');
  assert.strictEqual(PLP.store.studyTelemetry.length, 1);
  const rec = PLP.store.studyTelemetry[0];
  assert.strictEqual(rec.participant_code, 'P-07');
  assert.strictEqual(rec.assigned_condition, 'chronological');
  assert.strictEqual(rec.selected_listing_id, 'study-a01');
  assert.strictEqual(rec.is_valid_choice, true);
  assert.strictEqual(rec.elapsed_seconds >= 0 && rec.elapsed_seconds < 5, true, 'Monotonic timer must not be skewed by demoClock jumps');

  // Attempting to check in at 17:00 UTC on the expired 14:00-14:45 session MUST fail (no_show, 0s credited)
  const expiredCheckin = PLP.startSessionAsParticipant('sess-study-checkin', 'u-study');
  assert.strictEqual(expiredCheckin.success, false, 'Expired session at 17:00 UTC must not activate');
  const expiredSess = PLP.store.studySessions.find(s => s.id === 'sess-study-checkin');
  assert.strictEqual(expiredSess.status, 'no_show');
  assert.strictEqual(expiredSess.counted_duration_seconds, 0);

  // Reload prepared study dataset at 14:00 UTC (partner u-peer-1 pre-checked-in) and verify valid check-in at 14:05 UTC
  PLP.loadEvaluationStudyDataset({ scenario: 'scenario-web-review', chronoPlacement: 'middle' });
  PLP.advanceDemoClock(300); // 14:05 UTC (within 10-minute window)
  const checkinRes = PLP.startSessionAsParticipant('sess-study-checkin', 'u-study');
  assert.strictEqual(checkinRes.success, true);
  assert.strictEqual(checkinRes.waitingForPartner, false);
  assert.strictEqual(checkinRes.session.status, 'active');

  const approveRes = PLP.approveOutcomeVersion('sess-study-outcome', 1, 'u-study');
  assert.strictEqual(approveRes.success, true);
  assert.strictEqual(approveRes.isMutuallyConfirmed, true);

  // Verify Scenario B (chan-web, 10 listings) has identical eligible sets & differing display orders
  const compatB = PLP.getCandidateFeed('u-study', 'chan-web', 'compatibility');
  const chronoB = PLP.getCandidateFeed('u-study', 'chan-web', 'chronological');
  assert.strictEqual(compatB.items.length, 10);
  assert.deepStrictEqual(
    compatB.items.map(i => i.listing.id).slice().sort(),
    chronoB.items.map(i => i.listing.id).slice().sort()
  );
  assert.notDeepStrictEqual(
    compatB.items.map(i => i.listing.id),
    chronoB.items.map(i => i.listing.id)
  );
});

// ----------------------------------------------------------------------------
// TEST 16: Review v2 Regression 1 — Bidirectional Blocking in Exploratory Browsing & Response Creation/Reuse
// ----------------------------------------------------------------------------
runTest('Review v2 Regression 1: Bidirectional Blocking Prevents Contact in Exploratory Browsing & Responses', () => {
  const fresh = PLP.createInitialState();
  Object.keys(PLP.store).forEach(k => { delete PLP.store[k]; });
  Object.assign(PLP.store, fresh);

  // Prepare a withdrawn response from Alice to Bob's list-102 BEFORE blocking to test reactivation guard too
  const initResp = PLP.submitListingResponse('list-102', 'u-alice', '2026-10-25 16:00 UTC', 'Initial hello');
  assert.strictEqual(initResp.success, true);
  const wRes = PLP.withdrawResponse(initResp.response.id, 'u-alice');
  assert.strictEqual(wRes.success, true);
  const baseResponseCount = PLP.store.listingResponses.length;

  // Empty Alice's availability and enable exploratory broader browsing
  PLP.store.users['u-alice'].availability = [];
  PLP.toggleBroaderBrowsing(true);

  // Direction 1: Alice blocks Bob
  PLP.store.userBlocks.push({ blocker_id: 'u-alice', blocked_id: 'u-bob', created_at: '2026-10-20T12:00:00Z' });
  assert.strictEqual(PLP.areUsersBlocked('u-alice', 'u-bob'), true);

  // Verify minimal simulated DOM exploratory feed omits Bob's list-102
  const mockGrid = { innerHTML: '' };
  global.document = {
    getElementById: (id) => (id === 'listing-feed-grid' ? mockGrid : null),
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {}
  };
  try {
    PLP.toggleBroaderBrowsing(true);
    assert.strictEqual(mockGrid.innerHTML.includes('list-102'), false, 'Blocked author listing must never render in exploratory feed');

    const blocks = PLP.store.userBlocks;
    PLP.store.userBlocks = [];
    PLP.toggleBroaderBrowsing(true);
    assert.ok(mockGrid.innerHTML.includes('list-102'), 'Exploratory browsing shows the listing when there is no conflict');
    const listing = PLP.store.studyListings.find(l => l.id === 'list-102');
    PLP.store.studySessions.push({
      user_a_id: listing.author_id,
      user_b_id: 'u-carol',
      status: 'scheduled',
      starts_at: listing.starts_at,
      ends_at: listing.ends_at
    });
    PLP.toggleBroaderBrowsing(true);
    assert.ok(!mockGrid.innerHTML.includes('list-102'), 'Exploratory browsing excludes an overlapping booking for the author');
    PLP.store.studySessions.pop();
    const originalEnd = listing.ends_at;
    listing.ends_at = listing.starts_at;
    PLP.toggleBroaderBrowsing(true);
    assert.ok(!mockGrid.innerHTML.includes('list-102'), 'Exploratory browsing excludes an invalid listing interval');
    listing.ends_at = originalEnd;
    PLP.store.userBlocks = blocks;
  } finally {
    delete global.document;
  }

  // Attempting to reactivate withdrawn response OR open response modal OR create new response must fail
  const reactivate1 = PLP.submitListingResponse('list-102', 'u-alice', '2026-10-25 16:00 UTC', 'Blocked retry');
  assert.strictEqual(reactivate1.success, false);
  assert.strictEqual(PLP.store.listingResponses.length, baseResponseCount);
  assert.strictEqual(PLP.store.listingResponses[0].status, 'withdrawn');

  const modal1 = PLP.openResponseModal('list-102');
  assert.strictEqual(modal1.success, false);

  // Direction 2: Reverse block (Bob blocks Alice, no prior response row on a fresh listing)
  PLP.store.userBlocks = [{ blocker_id: 'u-bob', blocked_id: 'u-alice', created_at: '2026-10-20T12:05:00Z' }];
  PLP.store.listingResponses = [];
  const createBlocked2 = PLP.submitListingResponse('list-102', 'u-alice', '2026-10-25 16:00 UTC', 'Reverse blocked');
  assert.strictEqual(createBlocked2.success, false);
  assert.strictEqual(PLP.store.listingResponses.length, 0, 'Response count must remain unchanged when blocked in reverse direction');

  const reverseResp = PLP.submitListingResponse('list-101', 'u-bob', '2026-10-25 14:00 UTC', 'Blocker attempting contact');
  assert.strictEqual(reverseResp.success, false);
  assert.strictEqual(PLP.store.listingResponses.length, 0);

  const start = '2026-10-25T16:00:00Z';
  const end = '2026-10-25T17:00:00Z';
  const profileInputs = {
    'pref-tags': { value: 'graphs' },
    'pref-level': { value: 'intermediate' },
    'pref-goal': { value: 'exam_prep' },
    'pref-languages': { value: 'en' },
    'pref-availability': { value: [end + '..' + start, start + '..' + start, start + '..invalid', start + '..' + end].join(', ') }
  };
  global.document = { getElementById: id => profileInputs[id] ?? null };
  try {
    PLP.updateUserPreferences();
    assert.deepStrictEqual(PLP.store.users['u-alice'].availability, [{ starts_at: start, ends_at: end }]);
  } finally {
    delete global.document;
  }
});

// ----------------------------------------------------------------------------
// TEST 17: Review v2 Regression 2 — Persistent Two-Block Telemetry & Timed Trial Locks
// ----------------------------------------------------------------------------
runTest('Review v2 Regression 2: Two-Block Counterbalanced Telemetry Persistence & Trial State Locking', () => {
  PLP.clearStudyTelemetry();

  // Participant P-101: Block 1 Algorithms (compatibility) -> Block 2 Web Engineering (chronological)
  PLP.loadEvaluationStudyDataset({ scenario: 'scenario-algo-exam', chronoPlacement: 'middle' });
  PLP.startStudySelectionTrial({
    participantCode: 'P-101',
    scenarioId: 'scenario-algo-exam',
    condition: 'compatibility',
    channelId: 'chan-algo',
    viewerId: 'u-study',
    requiredDurationMinutes: 45
  });

  // During active timed trial, sort mode, channel, persona, and exploratory browsing are locked
  assert.strictEqual(PLP.setFeedSort('chronological').success, false);
  const personaSelect = { value: 'u-alice' };
  const channelSelect = { value: 'chan-web' };
  const selects = { 'persona-select': personaSelect, 'channel-select': channelSelect };
  const warnings = [];
  global.document = { getElementById: id => selects[id] ?? null };
  global.window = { alert: message => warnings.push(message) };
  try {
    assert.strictEqual(PLP.changeChannel('chan-web').success, false);
    assert.strictEqual(PLP.switchPersona('u-alice').success, false);
    assert.strictEqual(channelSelect.value, 'chan-algo');
    assert.strictEqual(personaSelect.value, 'u-study');
    assert.strictEqual(warnings.length, 2);
  } finally {
    delete global.window;
    delete global.document;
  }
  assert.strictEqual(PLP.toggleBroaderBrowsing(true).success, false);

  // Selecting a listing outside the displayed Algorithms candidate set is rejected without ending the trial
  const crossScenarioAttempt = PLP.recordStudySelection('study-w01');
  assert.strictEqual(crossScenarioAttempt.success, false);
  assert.strictEqual(PLP.exportStudyTelemetry('P-101').length, 0);

  // Valid selection in Block 1 completes Block 1
  const p101b1 = PLP.recordStudySelection('study-a01');
  assert.strictEqual(p101b1.success, true);

  // Switch scenario for Block 2 -> MUST preserve P-101's Block 1 record!
  PLP.loadEvaluationStudyDataset({ scenario: 'scenario-web-review', chronoPlacement: 'middle' });
  assert.strictEqual(PLP.exportStudyTelemetry('P-101').length, 1, 'Switching scenarios must not erase Block 1 record');

  PLP.startStudySelectionTrial({
    participantCode: 'P-101',
    scenarioId: 'scenario-web-review',
    condition: 'chronological',
    channelId: 'chan-web',
    viewerId: 'u-study',
    requiredDurationMinutes: 45
  });
  const p101b2 = PLP.recordStudySelection('study-w02');
  assert.strictEqual(p101b2.success, true);

  // Participant P-102: Reverse order -> Block 1 Web Engineering (chronological) -> Block 2 Algorithms (compatibility)
  PLP.loadEvaluationStudyDataset({ scenario: 'scenario-web-review', chronoPlacement: 'early' });
  PLP.startStudySelectionTrial({
    participantCode: 'P-102',
    scenarioId: 'scenario-web-review',
    condition: 'chronological',
    channelId: 'chan-web',
    viewerId: 'u-study',
    requiredDurationMinutes: 45
  });

  // Test direct-store mutation safeguard: mutating store.feedSort directly invalidates and restarts trial
  PLP.store.feedSort = 'compatibility';
  const mutatedAttempt = PLP.recordStudySelection('study-w01');
  assert.strictEqual(mutatedAttempt.success, false);
  assert.strictEqual(mutatedAttempt.invalidated, true);
  assert.strictEqual(PLP.store.feedSort, 'chronological', 'Restarted trial restores assigned chronological condition');

  // Now complete restarted Block 1 and Block 2 cleanly for P-102
  assert.strictEqual(PLP.recordStudySelection('study-w01').success, true);
  PLP.loadEvaluationStudyDataset({ scenario: 'scenario-algo-exam', chronoPlacement: 'late' });
  PLP.startStudySelectionTrial({
    participantCode: 'P-102',
    scenarioId: 'scenario-algo-exam',
    condition: 'compatibility',
    channelId: 'chan-algo',
    viewerId: 'u-study',
    requiredDurationMinutes: 45
  });
  assert.strictEqual(PLP.recordStudySelection('study-a02').success, true);

  // Verify exports for P-101 and P-102
  const exp101 = PLP.exportStudyTelemetry('P-101');
  assert.strictEqual(exp101.length, 2);
  assert.deepStrictEqual(exp101.map(r => r.scenario_id), ['scenario-algo-exam', 'scenario-web-review']);
  assert.deepStrictEqual(exp101.map(r => r.assigned_condition), ['compatibility', 'chronological']);

  const exp102 = PLP.exportStudyTelemetry('P-102');
  assert.strictEqual(exp102.length, 2);
  assert.deepStrictEqual(exp102.map(r => r.scenario_id), ['scenario-web-review', 'scenario-algo-exam']);
  assert.deepStrictEqual(exp102.map(r => r.assigned_condition), ['chronological', 'compatibility']);
});

// ----------------------------------------------------------------------------
// TEST 18: Review v2 Regression 3 — 10-Minute No-Show Zero-Credit Rule & Balanced Early/Middle/Late Placements
// ----------------------------------------------------------------------------
runTest('Review v2 Regression 3: 10-Minute No-Show Rule (0s Credit) & Balanced Chronological Placements', () => {
  const fresh = PLP.createInitialState();
  Object.keys(PLP.store).forEach(k => { delete PLP.store[k]; });
  Object.assign(PLP.store, fresh);

  // Schedule a session between Alice and Bob for 2026-10-25 16:00..17:00 UTC
  const r = PLP.submitListingResponse('list-102', 'u-alice', '2026-10-25 16:00 UTC', 'Let us study DP');
  const acc = PLP.acceptResponse(r.response.id, 'u-bob');
  assert.strictEqual(acc.success, true);
  const sess = acc.session;

  // Alice arrives at 16:02 UTC, Bob never arrives; at 16:10 UTC (+10m), session becomes no_show with 0s credited
  PLP.store.demoClock = '2026-10-25T16:02:00Z';
  const aliceCheckin = PLP.startSessionAsParticipant(sess.id, 'u-alice');
  assert.strictEqual(aliceCheckin.success, true);
  assert.strictEqual(aliceCheckin.waitingForPartner, true);
  assert.strictEqual(sess.status, 'scheduled');
  const messageCount = PLP.store.chatMessages[sess.id].length;
  const auditCount = PLP.store.auditLogs.length;
  const repeatedCheckin = PLP.startSessionAsParticipant(sess.id, 'u-alice');
  assert.strictEqual(repeatedCheckin.alreadyCheckedIn, true);
  assert.strictEqual(repeatedCheckin.waitingForPartner, true);
  assert.strictEqual(PLP.store.chatMessages[sess.id].length, messageCount);
  assert.strictEqual(PLP.store.auditLogs.length, auditCount);

  PLP.advanceDemoClockTo('2026-10-25T16:10:00Z');
  assert.strictEqual(sess.status, 'no_show');
  assert.strictEqual(sess.counted_duration_seconds, 0);
  assert.strictEqual(PLP.store.usageLedgers.filter(l => l.session_id === sess.id).length, 0);

  // Verify early, middle, and late newest-first placements place the 2 valid 45m targets at [2,3], [5,6], and [9,10]
  const expectedPositions = {
    early: [2, 3],
    middle: [5, 6],
    late: [9, 10]
  };

  ['early', 'middle', 'late'].forEach(placement => {
    PLP.loadEvaluationStudyDataset({ scenario: 'scenario-algo-exam', chronoPlacement: placement });
    const viewer = PLP.store.users['u-study'];
    const ranked = PLP.getCandidateFeed('u-study', 'chan-algo', 'compatibility').items;
    const newest = PLP.getCandidateFeed('u-study', 'chan-algo', 'chronological').items;

    const rankedValidPos = ranked
      .map((item, idx) => (PLP.isValidStudyChoice(viewer, item.listing, 45) ? idx + 1 : null))
      .filter(Boolean);
    const newestValidPos = newest
      .map((item, idx) => (PLP.isValidStudyChoice(viewer, item.listing, 45) ? idx + 1 : null))
      .filter(Boolean);

    assert.deepStrictEqual(rankedValidPos, [1, 4]);
    assert.deepStrictEqual(newestValidPos, expectedPositions[placement]);
  });
});

// ============================================================================
// SUMMARY
// ============================================================================
console.log('\n================================================================');
console.log('Prototype Test Suite Completed: Verified client-side interactions, canonical fixtures, and state machine guards (Production PostgreSQL concurrency & WebSockets remain Working-V1 scope).');
console.log('================================================================\n');

if (passedTests !== totalTests) {
  process.exit(1);
}
