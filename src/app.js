const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const logger = require('./config/logger');
const routes = require('./routes');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const app = express();

app.use(helmet());
app.use(cors());

// Morgan -> winston stream
app.use(
  morgan('combined', {
    stream: { write: (message) => logger.info(message.trim()) },
  })
);

// Capture the raw request body so the GitHub webhook signature can be
// verified against the exact bytes GitHub signed. Applies to all JSON
// bodies; cheap enough to do globally for this service's traffic profile.
app.use(
  express.json({
    limit: '5mb',
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);

app.use('/api', routes);

app.get('/', (req, res) => {
  res.json({ name: 'ai-code-review-system', status: 'running' });
});

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
