const express = require('express');
const {
  listDeadLetterJobs,
  getDeadLetterJob,
  retryDeadLetterJob,
  discardDeadLetterJob,
} = require('../controllers/dlqController');

const router = express.Router();

router.get('/', listDeadLetterJobs);
router.get('/:id', getDeadLetterJob);
router.post('/:id/retry', retryDeadLetterJob);
router.post('/:id/discard', discardDeadLetterJob);

module.exports = router;
