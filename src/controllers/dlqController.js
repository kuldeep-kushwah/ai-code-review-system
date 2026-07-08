const DeadLetterJob = require('../models/DeadLetterJob');
const { retryFromDeadLetter } = require('../queues/queues');
const asyncHandler = require('../middleware/asyncHandler');

/**
 * GET /api/dlq
 * Lists dead-lettered jobs (defaults to pending ones).
 */
const listDeadLetterJobs = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
  const status = req.query.status || 'pending';

  const filter = status === 'all' ? {} : { status };

  const [items, total] = await Promise.all([
    DeadLetterJob.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    DeadLetterJob.countDocuments(filter),
  ]);

  res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

/**
 * GET /api/dlq/:id
 */
const getDeadLetterJob = asyncHandler(async (req, res) => {
  const job = await DeadLetterJob.findById(req.params.id).lean();
  if (!job) return res.status(404).json({ error: 'Dead-letter job not found' });
  return res.json(job);
});

/**
 * POST /api/dlq/:id/retry
 * Re-enqueues the original job data onto the main review queue with a
 * fresh set of retry attempts, and marks the dead-letter record resolved.
 */
const retryDeadLetterJob = asyncHandler(async (req, res) => {
  const job = await DeadLetterJob.findById(req.params.id);
  if (!job) return res.status(404).json({ error: 'Dead-letter job not found' });

  if (job.status === 'resolved') {
    return res.status(400).json({ error: 'Job has already been resolved' });
  }

  await retryFromDeadLetter(job.data);

  job.status = 'retried';
  job.resolvedAt = new Date();
  await job.save();

  return res.json({ message: 'Job re-enqueued for processing', job });
});

/**
 * POST /api/dlq/:id/discard
 * Marks a dead-letter job as discarded without retrying it.
 */
const discardDeadLetterJob = asyncHandler(async (req, res) => {
  const job = await DeadLetterJob.findById(req.params.id);
  if (!job) return res.status(404).json({ error: 'Dead-letter job not found' });

  job.status = 'discarded';
  job.resolvedAt = new Date();
  await job.save();

  return res.json({ message: 'Job discarded', job });
});

module.exports = {
  listDeadLetterJobs,
  getDeadLetterJob,
  retryDeadLetterJob,
  discardDeadLetterJob,
};
