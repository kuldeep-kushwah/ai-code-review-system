const express = require('express');
const {
  getAllReviews,
  getReviewById,
  getReviewsByPR,
} = require('../controllers/reviewController');

const router = express.Router();

router.get('/', getAllReviews);
router.get('/pr/:owner/:repo/:number', getReviewsByPR);
router.get('/:id', getReviewById);

module.exports = router;
