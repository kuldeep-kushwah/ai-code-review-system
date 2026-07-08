const express = require('express');
const webhookRoutes = require('./webhookRoutes');
const reviewRoutes = require('./reviewRoutes');
const statsRoutes = require('./statsRoutes');
const dlqRoutes = require('./dlqRoutes');

const router = express.Router();

router.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

router.use('/webhooks', webhookRoutes);
router.use('/reviews', reviewRoutes);
router.use('/stats', statsRoutes);
router.use('/dlq', dlqRoutes);

module.exports = router;
