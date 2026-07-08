const { Worker } = require('bullmq');
const connection = require('./connection');
const config = require('../config/env');
const logger = require('../config/logger');
const reviewService = require('../services/reviewService');
const { dlqQueue } = require('./queues');

/**
 * Processes PR review jobs. On permanent failure (all attempts exhausted)
 * the job is forwarded to the dead-letter queue for persistence + manual retry.
 */
function createReviewWorker() {
  const worker = new Worker(
    config.queue.reviewQueueName,
    async (job) => reviewService.processReview(job.data),
    {
      connection,
      concurrency: config.queue.reviewConcurrency,
    }
  );

  worker.on('completed', (job) => {
    logger.info('Review job %s completed (PR #%s)', job.id, job.data.pullNumber);
  });

  worker.on('failed', async (job, err) => {
    if (!job) return;

    const attemptsMade = job.attemptsMade;
    const maxAttempts = job.opts.attempts || config.queue.maxRetryAttempts;

    logger.warn(
      'Review job %s failed (attempt %s/%s): %s',
      job.id,
      attemptsMade,
      maxAttempts,
      err.message
    );

    if (attemptsMade >= maxAttempts) {
      logger.error('Review job %s exhausted all retries, forwarding to DLQ', job.id);
      try {
        await dlqQueue.add('dead-letter', {
          originalQueue: config.queue.reviewQueueName,
          originalJobId: job.id,
          jobName: job.name,
          data: job.data,
          failedReason: err.message,
          stacktrace: (err.stack || '').split('\n').slice(0, 20),
          attemptsMade,
        });
      } catch (dlqErr) {
        logger.error('Failed to enqueue dead-letter job for %s: %s', job.id, dlqErr.message);
      }
    }
  });

  worker.on('error', (err) => {
    logger.error('Review worker error: %s', err.message);
  });

  return worker;
}

module.exports = { createReviewWorker };
