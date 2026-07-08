const app = require('./app');
const config = require('./config/env');
const logger = require('./config/logger');
const { connectDatabase } = require('./config/database');
const { startWorkers, stopWorkers } = require('./queues/index');

let server;

async function start() {
  await connectDatabase();

  if (!config.queue.disableWorkers) {
    await startWorkers();
  } else {
    logger.info('DISABLE_WORKERS=true - skipping in-process workers (run `npm run worker` separately)');
  }

  server = app.listen(config.port, () => {
    logger.info(`AI Code Review System listening on port ${config.port} [${config.env}]`);
  });
}

async function shutdown(signal) {
  logger.info('Received %s, shutting down gracefully...', signal);
  try {
    if (server) await new Promise((resolve) => server.close(resolve));
    await stopWorkers();
    process.exit(0);
  } catch (err) {
    logger.error('Error during shutdown: %s', err.message);
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection: %s', reason);
});

start().catch((err) => {
  logger.error('Failed to start server: %s', err.message);
  process.exit(1);
});
