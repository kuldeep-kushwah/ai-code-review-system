const { Octokit } = require('@octokit/rest');
const config = require('../config/env');
const logger = require('../config/logger');
const { SEVERITY_EMOJI } = require('../utils/constants');

function getClient() {
  if (!config.github.token) {
    throw new Error('GITHUB_TOKEN is not configured. Set it in your .env file.');
  }
  return new Octokit({ auth: config.github.token });
}

/**
 * Fetches PR metadata (title, author, branches, head sha, etc).
 */
async function getPRDetails(owner, repo, pullNumber) {
  const octokit = getClient();
  const { data } = await octokit.pulls.get({ owner, repo, pull_number: pullNumber });
  return {
    number: data.number,
    title: data.title,
    url: data.html_url,
    author: data.user?.login || 'unknown',
    branch: data.head?.ref || '',
    baseBranch: data.base?.ref || '',
    commitSha: data.head?.sha || '',
    state: data.state,
    draft: data.draft,
  };
}

/**
 * Fetches the list of changed files (with per-file patch/diff) for a PR.
 * Paginates automatically for large PRs.
 */
async function getPRFiles(owner, repo, pullNumber) {
  const octokit = getClient();
  const files = await octokit.paginate(octokit.pulls.listFiles, {
    owner,
    repo,
    pull_number: pullNumber,
    per_page: 100,
  });

  return files.map((f) => ({
    filename: f.filename,
    status: f.status,
    additions: f.additions,
    deletions: f.deletions,
    changes: f.changes,
    patch: f.patch || '',
  }));
}

/**
 * Posts a single summary comment on the PR (issue comment, not inline).
 */
async function postSummaryComment(owner, repo, pullNumber, body) {
  const octokit = getClient();
  const { data } = await octokit.issues.createComment({
    owner,
    repo,
    issue_number: pullNumber,
    body,
  });
  return { id: data.id, url: data.html_url };
}

/**
 * Posts a full review with inline comments attached to specific lines.
 * Falls back gracefully to a plain summary comment if inline comments
 * can't be attached (e.g. line no longer part of the diff).
 */
async function postReviewWithComments(owner, repo, pullNumber, commitSha, summaryBody, comments = []) {
  const octokit = getClient();

  if (!comments.length) {
    return postSummaryComment(owner, repo, pullNumber, summaryBody);
  }

  try {
    const { data } = await octokit.pulls.createReview({
      owner,
      repo,
      pull_number: pullNumber,
      commit_id: commitSha,
      event: 'COMMENT',
      body: summaryBody,
      comments: comments.map((c) => ({
        path: c.path,
        line: c.line,
        body: c.body,
      })),
    });
    return { id: data.id, url: data.html_url };
  } catch (err) {
    logger.warn('Failed to post inline review comments, falling back to summary comment: %s', err.message);
    return postSummaryComment(owner, repo, pullNumber, summaryBody);
  }
}

/**
 * Builds a nicely formatted markdown summary comment from a review result.
 */
function buildSummaryMarkdown(reviewResult) {
  const { summary, overallScore, severityCounts, filesReviewed, aiModel } = reviewResult;

  const lines = [
    '## 🤖 AI Code Review',
    '',
    summary || '_No summary provided._',
    '',
    `**Overall Score:** ${overallScore != null ? `${overallScore}/100` : 'N/A'}`,
    '',
    '**Issues found:**',
    `- ${SEVERITY_EMOJI.critical} Critical: ${severityCounts.critical}`,
    `- ${SEVERITY_EMOJI.major} Major: ${severityCounts.major}`,
    `- ${SEVERITY_EMOJI.minor} Minor: ${severityCounts.minor}`,
    `- ${SEVERITY_EMOJI.info} Info: ${severityCounts.info}`,
    '',
    `<sub>Reviewed ${filesReviewed.length} file(s) with ${aiModel}</sub>`,
  ];

  return lines.join('\n');
}

module.exports = {
  getPRDetails,
  getPRFiles,
  postSummaryComment,
  postReviewWithComments,
  buildSummaryMarkdown,
};
