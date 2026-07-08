/**
 * Small helpers for trimming/formatting GitHub file diffs before
 * they are sent to Claude, to keep prompts within reasonable token limits.
 */

const config = require('../config/env');

/**
 * Truncates an individual file patch if it exceeds the configured max size.
 */
function truncatePatch(patch = '') {
  const max = config.github.maxFileDiffSize;
  if (patch.length <= max) return patch;
  return `${patch.slice(0, max)}\n... [diff truncated, ${patch.length - max} more characters] ...`;
}

/**
 * Filters and caps the number of files sent for review, prioritizing
 * files that actually have a patch (renames/binary files often don't).
 */
function selectFilesForReview(files = []) {
  const withPatches = files.filter((f) => !!f.patch);
  return withPatches.slice(0, config.github.maxFilesPerReview);
}

/**
 * Builds a compact textual representation of the diff for the prompt.
 */
function formatFilesForPrompt(files = []) {
  return files
    .map((file) => {
      const patch = truncatePatch(file.patch || '');
      return [
        `### File: ${file.filename}`,
        `Status: ${file.status} | +${file.additions}/-${file.deletions}`,
        '```diff',
        patch,
        '```',
      ].join('\n');
    })
    .join('\n\n');
}

module.exports = { truncatePatch, selectFilesForReview, formatFilesForPrompt };
