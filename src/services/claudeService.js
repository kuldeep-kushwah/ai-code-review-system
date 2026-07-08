const Anthropic = require('@anthropic-ai/sdk');
const config = require('../config/env');
const logger = require('../config/logger');
const { formatFilesForPrompt } = require('../utils/diffParser');

let client = null;
function getClient() {
  if (!config.claude.apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not configured. Set it in your .env file.');
  }
  if (!client) {
    client = new Anthropic({ apiKey: config.claude.apiKey });
  }
  return client;
}

const SYSTEM_PROMPT = `You are an expert senior software engineer performing an automated code review on a GitHub pull request diff.

Review the code changes for:
- Bugs and correctness issues
- Security vulnerabilities
- Performance problems
- Code style / readability / maintainability
- Missing or inadequate tests

For every issue found, identify the exact file and, if possible, the line number in the NEW version of the file (the "+" side of the diff).

Respond with ONLY a single valid JSON object (no markdown fences, no prose before or after) matching this exact shape:

{
  "summary": "2-4 sentence overall summary of the PR quality and key concerns",
  "overallScore": 0-100 integer (100 = excellent, no issues),
  "files": [
    {
      "filename": "path/to/file.js",
      "issues": [
        {
          "line": 42,
          "severity": "critical|major|minor|info",
          "category": "bug|security|performance|style|testing|maintainability|other",
          "message": "Clear description of the issue",
          "suggestion": "Concrete suggestion to fix it"
        }
      ]
    }
  ]
}

If a file has no issues, omit it or return an empty issues array. If the diff is trivial (e.g. formatting only), it's fine to return a high score with no issues.`;

/**
 * Sends the PR diff to Claude and returns a parsed, structured review.
 */
async function reviewCode(prDetails, files) {
  const anthropic = getClient();

  const userPrompt = [
    `# Pull Request: ${prDetails.title}`,
    `Author: ${prDetails.author}`,
    `Branch: ${prDetails.branch} -> ${prDetails.baseBranch}`,
    '',
    '## Changed files',
    formatFilesForPrompt(files),
  ].join('\n');

  const start = Date.now();
  const response = await anthropic.messages.create({
    model: config.claude.model,
    max_tokens: config.claude.maxTokens,
    temperature: config.claude.temperature,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userPrompt }],
  });
  const processingTimeMs = Date.now() - start;

  const rawText = response.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n');

  const parsed = parseReviewJson(rawText);

  return {
    ...parsed,
    aiModel: config.claude.model,
    processingTimeMs,
    rawResponse: rawText,
  };
}

/**
 * Robustly extracts and parses the JSON object from Claude's response,
 * tolerating stray text or markdown fences around it.
 */
function parseReviewJson(text) {
  let jsonStr = text.trim();

  // Strip markdown code fences if present
  const fenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch) {
    jsonStr = fenceMatch[1];
  }

  // Fallback: grab from first { to last }
  if (!jsonStr.startsWith('{')) {
    const first = jsonStr.indexOf('{');
    const last = jsonStr.lastIndexOf('}');
    if (first !== -1 && last !== -1) {
      jsonStr = jsonStr.slice(first, last + 1);
    }
  }

  try {
    const parsed = JSON.parse(jsonStr);
    return {
      summary: parsed.summary || '',
      overallScore: typeof parsed.overallScore === 'number' ? parsed.overallScore : null,
      files: Array.isArray(parsed.files) ? parsed.files : [],
    };
  } catch (err) {
    logger.error('Failed to parse Claude review response as JSON: %s', err.message);
    return {
      summary: 'AI review could not be parsed. Please check the raw model output.',
      overallScore: null,
      files: [],
    };
  }
}

module.exports = { reviewCode };
