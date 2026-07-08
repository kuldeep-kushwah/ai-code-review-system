const logger = require('../config/logger');
const { connectDatabase } = require('../config/database');
const { createReviewWorker } = require('./reviewWorker');
const { createDlqWorker } = require('./dlqWorker');

let reviewWorker;
let dlqWorker;

/**
 * Starts both the review worker and the DLQ worker. Safe to call once
 * per process. Used both when embedded in the API server process and
 * when run standalone via `npm run worker`.
 */
async function startWorkers() {
  if (reviewWorker && dlqWorker) return { reviewWorker, dlqWorker };

  reviewWorker = createReviewWorker();
  dlqWorker = createDlqWorker();

  logger.info('Queue workers started (review + dlq)');
  return { reviewWorker, dlqWorker };
}

async function stopWorkers() {
  await Promise.all([reviewWorker?.close(), dlqWorker?.close()].filter(Boolean));
}

// Allow running as a standalone worker process: `node src/queues/index.js`
if (require.main === module) {
  (async () => {
    try {
      await connectDatabase();
      await startWorkers();
      logger.info('Standalone worker process ready');
    } catch (err) {
      logger.error('Failed to start standalone worker process: %s', err.message);
      process.exit(1);
    }
  })();

  const shutdown = async () => {
    logger.info('Shutting down worker process...');
    await stopWorkers();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { startWorkers, stopWorkers };
