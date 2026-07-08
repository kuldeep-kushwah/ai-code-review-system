const { Worker } = require('bullmq');
const connection = require('./connection');
const config = require('../config/env');
const logger = require('../config/logger');
const DeadLetterJob = require('../models/DeadLetterJob');
const Review = require('../models/Review');

/**
 * Persists dead-lettered jobs to MongoDB so they're visible via the
 * /api/dlq endpoints and can be inspected or retried manually.
 */
function createDlqWorker() {
  const worker = new Worker(
    config.queue.dlqQueueName,
    async (job) => {
      const { originalQueue, originalJobId, jobName, data, failedReason, stacktrace, attemptsMade } =
        job.data;

      await DeadLetterJob.create({
        originalQueue,
        originalJobId,
        jobName,
        data,
        reviewId: data?.reviewId || null,
        failedReason,
        stacktrace,
        attemptsMade,
        status: 'pending',
      });

      if (data?.reviewId) {
        await Review.findByIdAndUpdate(data.reviewId, {
          status: 'failed',
          error: failedReason,
        });
      }

      logger.info('Persisted dead-letter record for original job %s', originalJobId);
    },
    {
      connection,
      concurrency: config.queue.dlqConcurrency,
    }
  );

  worker.on('failed', (job, err) => {
    logger.error('DLQ worker failed to persist dead-letter job %s: %s', job?.id, err.message);
  });

  return worker;
}

module.exports = { createDlqWorker };
