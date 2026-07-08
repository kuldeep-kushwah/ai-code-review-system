const { Queue } = require('bullmq');
const connection = require('./connection');
const config = require('../config/env');

/**
 * Main queue: one job per PR review.
 * Jobs are configured with 3 attempts and exponential backoff (5s, 10s, 20s...).
 * A job that exhausts all attempts is picked up by the worker's 'failed'
 * handler and forwarded to the dead-letter queue.
 */
const reviewQueue = new Queue(config.queue.reviewQueueName, {
  connection,
  defaultJobOptions: {
    attempts: config.queue.maxRetryAttempts,
    backoff: {
      type: 'exponential',
      delay: config.queue.retryBackoffDelayMs,
    },
    removeOnComplete: { count: 1000 },
    removeOnFail: false, // keep failed jobs until the DLQ worker has processed them
  },
});

/**
 * Dead-letter queue. Jobs land here once the main queue has exhausted
 * all retries. Its worker's only responsibility is to persist a
 * DeadLetterJob record in MongoDB for visibility + manual/API-triggered retry.
 */
const dlqQueue = new Queue(config.queue.dlqQueueName, {
  connection,
  defaultJobOptions: {
    attempts: 1,
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 1000 },
  },
});

/**
 * Enqueues a new PR review job.
 */
async function enqueueReview({ reviewId, owner, repo, pullNumber, commitSha, action }) {
  return reviewQueue.add(
    'review-pr',
    { reviewId, owner, repo, pullNumber, commitSha, action },
    { jobId: `review-${reviewId}` }
  );
}

/**
 * Re-enqueues the original job data from a dead-letter record, e.g. after
 * a manual fix or transient outage (used by the DLQ retry API endpoint).
 */
async function retryFromDeadLetter(originalData) {
  return reviewQueue.add('review-pr', originalData, {
    jobId: `retry-${originalData.reviewId}-${Date.now()}`,
  });
}

module.exports = { reviewQueue, dlqQueue, enqueueReview, retryFromDeadLetter };
