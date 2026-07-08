require('dotenv').config();

/**
 * Centralized, validated environment configuration.
 * Every other module should read config from here rather than
 * touching process.env directly.
 */
const required = ['MONGODB_URI'];

const missing = required.filter((key) => !process.env[key]);
if (missing.length > 0) {
  // eslint-disable-next-line no-console
  console.warn(
    `[config] Missing recommended env vars: ${missing.join(', ')}. ` +
      'The app may not function correctly until these are set in .env'
  );
}

const toBool = (val, fallback = false) => {
  if (val === undefined || val === '') return fallback;
  return String(val).toLowerCase() === 'true';
};

const toInt = (val, fallback) => {
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? fallback : n;
};

const config = {
  env: process.env.NODE_ENV || 'development',
  port: toInt(process.env.PORT, 3000),

  mongodb: {
    uri: process.env.MONGODB_URI || '',
  },

  redis: {
    url: process.env.REDIS_URL || '',
    host: process.env.REDIS_HOST || 'localhost',
    port: toInt(process.env.REDIS_PORT, 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    db: toInt(process.env.REDIS_DB, 0),
  },

  claude: {
    apiKey: process.env.ANTHROPIC_API_KEY || '',
    model: process.env.CLAUDE_MODEL || 'claude-sonnet-4-6',
    maxTokens: toInt(process.env.CLAUDE_MAX_TOKENS, 4096),
    temperature: parseFloat(process.env.CLAUDE_TEMPERATURE || '0.2'),
  },

  github: {
    token: process.env.GITHUB_TOKEN || '',
    webhookSecret: process.env.GITHUB_WEBHOOK_SECRET || '',
    maxFileDiffSize: toInt(process.env.GITHUB_MAX_FILE_DIFF_SIZE, 100000),
    maxFilesPerReview: toInt(process.env.GITHUB_MAX_FILES_PER_REVIEW, 40),
  },

  queue: {
    reviewQueueName: process.env.REVIEW_QUEUE_NAME || 'code-review',
    dlqQueueName: process.env.DLQ_QUEUE_NAME || 'code-review-dlq',
    reviewConcurrency: toInt(process.env.REVIEW_QUEUE_CONCURRENCY, 5),
    dlqConcurrency: toInt(process.env.DLQ_QUEUE_CONCURRENCY, 2),
    maxRetryAttempts: toInt(process.env.MAX_RETRY_ATTEMPTS, 3),
    retryBackoffDelayMs: toInt(process.env.RETRY_BACKOFF_DELAY_MS, 5000),
    disableWorkers: toBool(process.env.DISABLE_WORKERS, false),
  },

  logLevel: process.env.LOG_LEVEL || 'info',
};

module.exports = config;
