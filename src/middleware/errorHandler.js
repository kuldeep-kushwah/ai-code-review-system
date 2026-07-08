const logger = require('../config/logger');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  logger.error('Unhandled error on %s %s: %s', req.method, req.originalUrl, err.stack || err.message);

  res.status(status).json({
    error: err.publicMessage || 'Internal server error',
    ...(process.env.NODE_ENV !== 'production' ? { detail: err.message } : {}),
  });
}

function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

module.exports = { errorHandler, notFoundHandler };
