const crypto = require('crypto');
const config = require('../config/env');
const logger = require('../config/logger');

/**
 * Verifies the `X-Hub-Signature-256` header GitHub sends with every
 * webhook delivery, using the raw request body (req.rawBody, captured
 * by the express.json verify hook in app.js) and the configured secret.
 */
function verifyGithubSignature(req, res, next) {
  const secret = config.github.webhookSecret;

  if (!secret) {
    logger.warn('GITHUB_WEBHOOK_SECRET is not set - skipping signature verification. Do NOT do this in production.');
    return next();
  }

  const signature = req.headers['x-hub-signature-256'];
  if (!signature) {
    return res.status(401).json({ error: 'Missing X-Hub-Signature-256 header' });
  }

  if (!req.rawBody) {
    logger.error('Raw body not available for signature verification');
    return res.status(500).json({ error: 'Server misconfiguration: raw body unavailable' });
  }

  const expected =
    'sha256=' + crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex');

  const sigBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  const isValid =
    sigBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(sigBuffer, expectedBuffer);

  if (!isValid) {
    return res.status(401).json({ error: 'Invalid webhook signature' });
  }

  return next();
}

module.exports = verifyGithubSignature;
