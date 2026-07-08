const IORedis = require('ioredis');
const config = require('../config/env');
const logger = require('../config/logger');

/**
 * Shared ioredis connection for BullMQ.
 * BullMQ requires maxRetriesPerRequest to be null on the connection
 * it uses for blocking commands (Workers/QueueEvents).
 */
function createRedisConnection() {
  const options = {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  };

  const connection = config.redis.url
    ? new IORedis(config.redis.url, options)
    : new IORedis({
        host: config.redis.host,
        port: config.redis.port,
        password: config.redis.password,
        db: config.redis.db,
        ...options,
      });

  connection.on('connect', () => logger.info('Redis connected (%s:%s)', config.redis.host, config.redis.port));
  connection.on('error', (err) => logger.error('Redis connection error: %s', err.message));

  return connection;
}

// Singleton connection reused by all queues/workers in this process
const connection = createRedisConnection();

module.exports = connection;
