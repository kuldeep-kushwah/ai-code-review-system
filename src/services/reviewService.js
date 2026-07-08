const Review = require('../models/Review');
const githubService = require('./githubService');
const claudeService = require('./claudeService');
const developerPatternService = require('./developerPatternService');
const logger = require('../config/logger');

/**
 * Main orchestration for a single PR review job. Called by the BullMQ
 * worker. Throwing from here signals a failed job and triggers BullMQ's
 * retry/backoff mechanism.
 */
async function processReview(jobData) {
  const { reviewId, owner, repo, pullNumber } = jobData;

  const review = await Review.findById(reviewId);
  if (!review) {
    throw new Error(`Review record ${reviewId} not found`);
  }

  review.status = 'processing';
  await review.save();

  try {
    const prDetails = await githubService.getPRDetails(owner, repo, pullNumber);
    const files = await githubService.getPRFiles(owner, repo, pullNumber);

    if (files.length === 0) {
      review.status = 'completed';
      review.summary = 'No reviewable file changes were found on this pull request.';
      review.overallScore = 100;
      await review.save();
      return review;
    }

    const aiResult = await claudeService.reviewCode(prDetails, files);

    const filesReviewed = files.map((f) => {
      const match = aiResult.files.find((rf) => rf.filename === f.filename);
      return {
        filename: f.filename,
        status: f.status,
        additions: f.additions,
        deletions: f.deletions,
        changes: f.changes,
        issues: match?.issues || [],
      };
    });

    const severityCounts = { critical: 0, major: 0, minor: 0, info: 0 };
    for (const f of filesReviewed) {
      for (const issue of f.issues) {
        if (severityCounts[issue.severity] !== undefined) {
          severityCounts[issue.severity] += 1;
        }
      }
    }

    review.repository = { owner, name: repo, fullName: `${owner}/${repo}` };
    review.pullRequest = {
      number: prDetails.number,
      title: prDetails.title,
      url: prDetails.url,
      author: prDetails.author,
      branch: prDetails.branch,
      baseBranch: prDetails.baseBranch,
    };
    review.commitSha = prDetails.commitSha;
    review.filesReviewed = filesReviewed;
    review.summary = aiResult.summary;
    review.overallScore = aiResult.overallScore;
    review.severityCounts = severityCounts;
    review.aiModel = aiResult.aiModel;
    review.processingTimeMs = aiResult.processingTimeMs;
    review.status = 'completed';

    // Post results back to GitHub (best-effort; don't fail the whole job
    // if only the comment-posting step fails)
    try {
      const summaryBody = githubService.buildSummaryMarkdown(review);
      const inlineComments = filesReviewed.flatMap((f) =>
        f.issues
          .filter((i) => i.line)
          .map((i) => ({
            path: f.filename,
            line: i.line,
            body: `**[${i.severity.toUpperCase()} / ${i.category}]** ${i.message}${
              i.suggestion ? `\n\n_Suggestion:_ ${i.suggestion}` : ''
            }`,
          }))
      );

      const posted = await githubService.postReviewWithComments(
        owner,
        repo,
        pullNumber,
        prDetails.commitSha,
        summaryBody,
        inlineComments
      );
      review.githubCommentId = posted.id;
      review.githubCommentUrl = posted.url;
    } catch (postErr) {
      logger.error('Failed to post review comment to GitHub: %s', postErr.message);
      review.error = `Review completed but posting to GitHub failed: ${postErr.message}`;
    }

    await review.save();

    await developerPatternService.recordReviewOutcome({
      username: prDetails.author,
      repository: `${owner}/${repo}`,
      prNumber,
      review,
    });

    return review;
  } catch (err) {
    review.status = 'failed';
    review.error = err.message;
    review.retryCount += 1;
    await review.save();
    logger.error('Review processing failed for %s/%s#%s: %s', owner, repo, pullNumber, err.message);
    throw err; // rethrow so BullMQ retry/backoff kicks in
  }
}

module.exports = { processReview };
