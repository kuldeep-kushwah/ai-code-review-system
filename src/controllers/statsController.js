const Review = require('../models/Review');
const developerPatternService = require('../services/developerPatternService');
const asyncHandler = require('../middleware/asyncHandler');

/**
 * GET /api/stats/overview
 * High-level system-wide stats: totals, status breakdown, average score,
 * and issue counts by category/severity.
 */
const getOverviewStats = asyncHandler(async (req, res) => {
  const [totals, statusBreakdown, scoreAgg, severityAgg] = await Promise.all([
    Review.countDocuments(),
    Review.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Review.aggregate([
      { $match: { overallScore: { $ne: null } } },
      { $group: { _id: null, avgScore: { $avg: '$overallScore' } } },
    ]),
    Review.aggregate([
      {
        $group: {
          _id: null,
          critical: { $sum: '$severityCounts.critical' },
          major: { $sum: '$severityCounts.major' },
          minor: { $sum: '$severityCounts.minor' },
          info: { $sum: '$severityCounts.info' },
        },
      },
    ]),
  ]);

  const byStatus = statusBreakdown.reduce((acc, s) => {
    acc[s._id] = s.count;
    return acc;
  }, {});

  res.json({
    totalReviews: totals,
    byStatus,
    averageScore: scoreAgg[0]?.avgScore ? Math.round(scoreAgg[0].avgScore * 10) / 10 : null,
    severityCounts: severityAgg[0]
      ? {
          critical: severityAgg[0].critical,
          major: severityAgg[0].major,
          minor: severityAgg[0].minor,
          info: severityAgg[0].info,
        }
      : { critical: 0, major: 0, minor: 0, info: 0 },
  });
});

/**
 * GET /api/stats/developer/:username
 */
const getDeveloperStats = asyncHandler(async (req, res) => {
  const stats = await developerPatternService.getDeveloperStats(req.params.username);
  if (!stats) {
    return res.status(404).json({ error: 'No stats found for this developer yet' });
  }
  return res.json(stats);
});

/**
 * GET /api/stats/developers
 * Leaderboard-style listing of all tracked developers.
 */
const listDeveloperStats = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
  const result = await developerPatternService.listDeveloperStats({ page, limit });
  res.json(result);
});

/**
 * GET /api/stats/repo/:owner/:repo
 */
const getRepoStats = asyncHandler(async (req, res) => {
  const { owner, repo } = req.params;
  const fullName = `${owner}/${repo}`;

  const [total, avgAgg] = await Promise.all([
    Review.countDocuments({ 'repository.fullName': fullName }),
    Review.aggregate([
      { $match: { 'repository.fullName': fullName, overallScore: { $ne: null } } },
      { $group: { _id: null, avgScore: { $avg: '$overallScore' } } },
    ]),
  ]);

  res.json({
    repository: fullName,
    totalReviews: total,
    averageScore: avgAgg[0]?.avgScore ? Math.round(avgAgg[0].avgScore * 10) / 10 : null,
  });
});

module.exports = { getOverviewStats, getDeveloperStats, listDeveloperStats, getRepoStats };
