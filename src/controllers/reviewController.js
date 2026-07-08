const Review = require('../models/Review');
const asyncHandler = require('../middleware/asyncHandler');

/**
 * GET /api/reviews
 * Paginated review history with optional filters.
 */
const getAllReviews = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
  const { status, owner, repo, author } = req.query;

  const filter = {};
  if (status) filter.status = status;
  if (owner) filter['repository.owner'] = owner;
  if (repo) filter['repository.name'] = repo;
  if (author) filter['pullRequest.author'] = author;

  const [items, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Review.countDocuments(filter),
  ]);

  res.json({
    items,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

/**
 * GET /api/reviews/:id
 */
const getReviewById = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id).lean();
  if (!review) {
    return res.status(404).json({ error: 'Review not found' });
  }
  return res.json(review);
});

/**
 * GET /api/reviews/pr/:owner/:repo/:number
 * Returns the review history for a specific PR (there may be multiple
 * reviews if the PR received several `synchronize` pushes).
 */
const getReviewsByPR = asyncHandler(async (req, res) => {
  const { owner, repo, number } = req.params;
  const reviews = await Review.find({
    'repository.owner': owner,
    'repository.name': repo,
    'pullRequest.number': parseInt(number, 10),
  })
    .sort({ createdAt: -1 })
    .lean();

  res.json({ items: reviews });
});

module.exports = { getAllReviews, getReviewById, getReviewsByPR };
