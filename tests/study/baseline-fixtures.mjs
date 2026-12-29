// Hand-calculated reference values. Keep these independent of both implementations.
const viewer = (topic_tags, knowledge_level, study_goal) => ({ topic_tags, knowledge_level, study_goal })
const listing = (topic_tags, author_level, study_goal) => ({ topic_tags, author_level, study_goal })

export const scores = [
  {
    name: 'A',
    viewer: viewer(['asyncio', 'fastapi'], 'intermediate', 'completing_project'),
    listing: listing(['asyncio', 'fastapi'], 'intermediate', 'completing_project'),
    expected: { T: 1, G: 1, L: 1, score: 100, display: '100.0 / 100' },
  },
  {
    name: 'B / M-01',
    viewer: viewer(['derivatives', 'limits'], 'beginner', 'practicing_exercises'),
    listing: listing(['derivatives', 'integrals'], 'intermediate', 'practicing_exercises'),
    expected: { T: 1 / 3, G: 1, L: 0.5, score: 365 / 6, display: '60.8 / 100' },
  },
  {
    name: 'C',
    viewer: viewer(['graphs', 'trees'], 'intermediate', 'preparing_assessment'),
    listing: listing(['graphs'], 'advanced', 'understanding_concept'),
    expected: { T: 0.5, G: 0, L: 0.5, score: 32.5, display: '32.5 / 100' },
  },
  {
    name: 'D',
    viewer: viewer(['graphs', 'trees'], 'beginner', 'preparing_assessment'),
    listing: listing(['graphs', 'sorting', 'loops'], 'advanced', 'understanding_concept'),
    expected: { T: 0.25, G: 0, L: 0, score: 10, display: '10.0 / 100' },
  },
]

export const coverage = [
  ['adjacent', [['14:00', '14:30'], ['14:30', '15:00']], true],
  ['one-minute gap', [['14:00', '14:29'], ['14:30', '15:00']], false],
  ['unsorted overlap', [['14:15', '15:00'], ['14:00', '14:30']], true],
  ['missing schedule', [], false],
]

export const scenarios = [
  {
    id: 'scenario-algo-exam', channel: 'chan-algo', prefix: 'study-a', date: '2026-11-02',
    tags: ['dynamic-programming', 'graphs'], goal: 'exam_prep',
  },
  {
    id: 'scenario-web-review', channel: 'chan-web', prefix: 'study-w', date: '2026-11-03',
    tags: ['typescript', 'react'], goal: 'code_review',
  },
]

// Both sets use the same suffixes. Only 01 and 02 satisfy the 45-minute task.
export const ranked = ['01', '03', '07', '02', '04', '05', '09', '06', '08', '10']
export const rankedScores = [100, 87.5, 80, 67.5, 65, 365 / 6, 60, 32.5, 25, 12.5]
export const chronological = {
  early:  ['03', '01', '02', '04', '05', '06', '07', '08', '09', '10'],
  middle: ['03', '04', '05', '06', '01', '02', '07', '08', '09', '10'],
  late:   ['03', '04', '05', '06', '07', '08', '09', '10', '02', '01'],
}
