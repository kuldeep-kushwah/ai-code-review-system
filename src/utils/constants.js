module.exports = {
  PR_ACTIONS_TO_REVIEW: ['opened', 'synchronize', 'reopened', 'ready_for_review'],

  SEVERITY_LEVELS: ['critical', 'major', 'minor', 'info'],

  ISSUE_CATEGORIES: [
    'bug',
    'security',
    'performance',
    'style',
    'testing',
    'maintainability',
    'other',
  ],

  SEVERITY_EMOJI: {
    critical: '🔴',
    major: '🟠',
    minor: '🟡',
    info: '🔵',
  },
};
