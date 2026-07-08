const DeveloperPattern = require('../models/DeveloperPattern');
const logger = require('../config/logger');

/**
 * Updates the rolling per-developer stats after a review completes.
 * Tracks issue categories, recurring mistakes, and score trends so
 * patterns can be surfaced back to the team over time.
 */
async function recordReviewOutcome({ username, repository, prNumber, review }) {
  if (!username) return null;

  const allIssues = (review.filesReviewed || []).flatMap((f) => f.issues || []);

  const categoryIncrements = allIssues.reduce((acc, issue) => {
    const cat = issue.category || 'other';
    acc[cat] = (acc[cat] || 0) + 1;
    return acc;
  }, {});

  const pattern =
    (await DeveloperPattern.findOne({ username })) ||
    new DeveloperPattern({ username });

  pattern.totalPRsReviewed += 1;
  pattern.totalIssuesFound += allIssues.length;

  for (const [cat, count] of Object.entries(categoryIncrements)) {
    if (pattern.issuesByCategory[cat] !== undefined) {
      pattern.issuesByCategory[cat] += count;
    } else {
      pattern.issuesByCategory.other += count;
    }
  }

  // Track recurring mistakes (group by category + rough message fingerprint)
  for (const issue of allIssues) {
    const fingerprint = `${issue.category}:${(issue.message || '').slice(0, 80)}`;
    const existing = pattern.commonMistakes.find(
      (m) => `${m.category}:${m.description}` === fingerprint
    );
    if (existing) {
      existing.count += 1;
      existing.lastSeen = new Date();
    } else if (pattern.commonMistakes.length < 100) {
      pattern.commonMistakes.push({
        category: issue.category,
        description: (issue.message || '').slice(0, 80),
        count: 1,
        lastSeen: new Date(),
      });
    }
  }

  if (review.overallScore != null) {
    pattern.scoreHistory.push({
      repository,
      prNumber,
      score: review.overallScore,
      date: new Date(),
    });
    // Keep the last 100 scores to bound document size
    if (pattern.scoreHistory.length > 100) {
      pattern.scoreHistory = pattern.scoreHistory.slice(-100);
    }
    const scores = pattern.scoreHistory.map((s) => s.score);
    pattern.averageScore = Math.round(
      (scores.reduce((a, b) => a + b, 0) / scores.length) * 10
    ) / 10;
  }

  if (repository && !pattern.repositories.includes(repository)) {
    pattern.repositories.push(repository);
  }

  pattern.lastReviewedAt = new Date();

  await pattern.save();
  logger.info('Updated developer pattern for %s (%d total PRs)', username, pattern.totalPRsReviewed);
  return pattern;
}

async function getDeveloperStats(username) {
  return DeveloperPattern.findOne({ username }).lean();
}

async function listDeveloperStats({ page = 1, limit = 20 } = {}) {
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    DeveloperPattern.find()
      .sort({ totalPRsReviewed: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    DeveloperPattern.countDocuments(),
  ]);
  return { items, total, page, limit };
}

module.exports = { recordReviewOutcome, getDeveloperStats, listDeveloperStats };
