const express = require('express');
const {
  getOverviewStats,
  getDeveloperStats,
  listDeveloperStats,
  getRepoStats,
} = require('../controllers/statsController');

const router = express.Router();

router.get('/overview', getOverviewStats);
router.get('/developers', listDeveloperStats);
router.get('/developer/:username', getDeveloperStats);
router.get('/repo/:owner/:repo', getRepoStats);

module.exports = router;
