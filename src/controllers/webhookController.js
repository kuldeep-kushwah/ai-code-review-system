const Review = require('../models/Review');
const { enqueueReview } = require('../queues/queues');
const { PR_ACTIONS_TO_REVIEW } = require('../utils/constants');
const logger = require('../config/logger');
const asyncHandler = require('../middleware/asyncHandler');

/**
 * Receives GitHub webhook deliveries. Only `pull_request` events with an
 * action we care about are turned into review jobs; everything else is
 * acknowledged but ignored so GitHub doesn't retry/disable the webhook.
 */
const handleGithubWebhook = asyncHandler(async (req, res) => {
  const event = req.headers['x-github-event'];
  const payload = req.body;

  if (event === 'ping') {
    return res.status(200).json({ message: 'pong' });
  }

  if (event !== 'pull_request') {
    return res.status(200).json({ message: `Event '${event}' ignored` });
  }

  const { action, pull_request: pr, repository } = payload;

  if (!PR_ACTIONS_TO_REVIEW.includes(action)) {
    return res.status(200).json({ message: `Action '${action}' ignored` });
  }

  const owner = repository.owner.login;
  const repo = repository.name;
  const pullNumber = pr.number;

  const review = await Review.create({
    repository: { owner, name: repo, fullName: repository.full_name },
    pullRequest: {
      number: pullNumber,
      title: pr.title,
      url: pr.html_url,
      author: pr.user?.login || 'unknown',
      branch: pr.head?.ref || '',
      baseBranch: pr.base?.ref || '',
    },
    commitSha: pr.head?.sha || '',
    triggerAction: action,
    status: 'pending',
  });

  await enqueueReview({
    reviewId: review._id.toString(),
    owner,
    repo,
    pullNumber,
    commitSha: pr.head?.sha || '',
    action,
  });

  logger.info('Enqueued review %s for %s/%s#%s (%s)', review._id, owner, repo, pullNumber, action);

  return res.status(202).json({
    message: 'Review queued',
    reviewId: review._id,
  });
});

module.exports = { handleGithubWebhook };
