const express = require('express');
const { handleGithubWebhook } = require('../controllers/webhookController');
const verifyGithubSignature = require('../middleware/verifyGithubSignature');

const router = express.Router();

router.post('/github', verifyGithubSignature, handleGithubWebhook);

module.exports = router;
