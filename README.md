# AI Code Review System

An automated code review system that listens for GitHub pull request events, sends the diff to Claude for review, posts the results back as PR comments, and tracks review history and per-developer patterns over time.

## Stack

- **Node.js + Express** — HTTP API and webhook endpoint
- **BullMQ + Redis** — asynchronous job queue with retries and a dead-letter queue
- **MongoDB + Mongoose** — review history and developer pattern storage
- **Anthropic Claude API** (`claude-sonnet-4-6`) — AI-generated code review
- **GitHub Webhooks + REST API** — receive PR events, fetch diffs, post comments

## How it works

1. GitHub sends a `pull_request` webhook event to `POST /api/webhooks/github`.
2. The signature is verified (`X-Hub-Signature-256`), a `Review` document is created with status `pending`, and a job is enqueued on the `code-review` BullMQ queue.
3. The HTTP response returns immediately (`202 Accepted`) — actual review work happens asynchronously.
4. A worker process picks up the job: fetches the PR diff via the GitHub API, sends it to Claude, parses the structured JSON response, saves the results to MongoDB, and posts a summary comment (plus inline comments) back on the PR.
5. If a job fails, BullMQ retries it up to 3 times with exponential backoff (5s → 10s → 20s). If all retries are exhausted, the job is forwarded to a dead-letter queue, persisted to MongoDB (`DeadLetterJob`), and can be inspected or manually retried via the API.
6. Developer-level stats (issue categories, recurring mistakes, score trend) are updated after every completed review.

```
GitHub PR event
      │
      ▼
POST /api/webhooks/github  ──▶  Review doc (pending)  ──▶  BullMQ "code-review" queue
                                                                   │
                                                                   ▼
                                                          reviewWorker.js
                                                    (fetch diff → Claude → save → comment)
                                                                   │
                                        success ◀──────────────────┼──────────────────▶ failure (retry x3, backoff)
                                           │                                                   │
                                     Review: completed                              all retries exhausted
                                     DeveloperPattern updated                                   │
                                                                                                 ▼
                                                                                     BullMQ "code-review-dlq" queue
                                                                                                 │
                                                                                                 ▼
                                                                                        dlqWorker.js persists
                                                                                        DeadLetterJob in MongoDB
                                                                                                 │
                                                                                 GET/POST /api/dlq/:id/retry
```

## Folder structure

```
ai-code-review-system/
├── src/
│   ├── config/
│   │   ├── env.js            # centralized, validated env config
│   │   ├── database.js       # Mongoose connection
│   │   └── logger.js         # winston logger
│   ├── models/
│   │   ├── Review.js
│   │   ├── DeveloperPattern.js
│   │   └── DeadLetterJob.js
│   ├── services/
│   │   ├── githubService.js       # PR details/diff, posting comments
│   │   ├── claudeService.js       # prompt building + Claude API call
│   │   ├── reviewService.js       # orchestrates a single review job
│   │   └── developerPatternService.js
│   ├── queues/
│   │   ├── connection.js     # shared ioredis connection
│   │   ├── queues.js         # Queue instances + enqueue helpers
│   │   ├── reviewWorker.js   # main queue worker (3 retries, backoff)
│   │   ├── dlqWorker.js      # persists dead-lettered jobs to Mongo
│   │   └── index.js          # starts both workers (embedded or standalone)
│   ├── controllers/
│   │   ├── webhookController.js
│   │   ├── reviewController.js
│   │   ├── statsController.js
│   │   └── dlqController.js
│   ├── routes/
│   │   ├── webhookRoutes.js
│   │   ├── reviewRoutes.js
│   │   ├── statsRoutes.js
│   │   ├── dlqRoutes.js
│   │   └── index.js
│   ├── middleware/
│   │   ├── verifyGithubSignature.js
│   │   ├── errorHandler.js
│   │   └── asyncHandler.js
│   ├── utils/
│   │   ├── constants.js
│   │   └── diffParser.js
│   ├── app.js                # Express app wiring
│   └── server.js             # process entrypoint (API + optional workers)
├── .env / .env.example
├── Dockerfile
├── docker-compose.yml
└── package.json
```

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env` if you need a fresh copy — a `.env` is already included pre-filled with your Redis and MongoDB settings. Fill in the two remaining secrets before starting the app:

| Variable | Description |
|---|---|
| `ANTHROPIC_API_KEY` | Your Anthropic API key |
| `GITHUB_WEBHOOK_SECRET` | Secret you set on the GitHub webhook |
| `GITHUB_TOKEN` | A GitHub personal access token (repo scope) or GitHub App installation token, used to fetch diffs and post comments |

Full variable reference:

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `MONGODB_URI` | — | MongoDB/Atlas connection string |
| `REDIS_HOST` / `REDIS_PORT` | `localhost` / `6379` | Or set `REDIS_URL` instead |
| `CLAUDE_MODEL` | `claude-sonnet-4-6` | Model used for reviews |
| `CLAUDE_MAX_TOKENS` | `4096` | Max output tokens per review |
| `GITHUB_MAX_FILE_DIFF_SIZE` | `100000` | Truncates huge per-file diffs before sending to Claude |
| `GITHUB_MAX_FILES_PER_REVIEW` | `40` | Caps number of files reviewed per PR |
| `MAX_RETRY_ATTEMPTS` | `3` | BullMQ job attempts before moving to DLQ |
| `RETRY_BACKOFF_DELAY_MS` | `5000` | Base delay for exponential backoff |
| `DISABLE_WORKERS` | `false` | Set `true` to run the API only and run `npm run worker` as a separate process |

### 3. Start Redis

You already have Redis running locally via Docker on `6379` — nothing to do here. Otherwise:

```bash
docker run -d --name redis -p 6379:6379 redis:7-alpine
```

### 4. Run the app

```bash
# API + embedded workers in one process
npm run dev

# or, run the API and workers as separate processes
DISABLE_WORKERS=true npm run dev
npm run worker:dev
```

### 5. Expose the webhook locally (for testing)

Use a tunnel like ngrok while developing:

```bash
ngrok http 3000
```

Then in your GitHub repo, go to **Settings → Webhooks → Add webhook**:

- **Payload URL**: `https://<your-ngrok-domain>/api/webhooks/github`
- **Content type**: `application/json`
- **Secret**: same value as `GITHUB_WEBHOOK_SECRET`
- **Events**: select "Pull requests"

## Docker

```bash
docker compose up --build
```

This starts three containers: `redis`, `app` (HTTP API, workers disabled), and `worker` (dedicated queue worker). MongoDB is assumed to be your Atlas cluster; no local Mongo container is started (uncomment the `mongo` service in `docker-compose.yml` if you want one).

## REST API

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/webhooks/github` | GitHub webhook receiver |
| `GET` | `/api/reviews` | Paginated review history (`?page&limit&status&owner&repo&author`) |
| `GET` | `/api/reviews/:id` | Single review by ID |
| `GET` | `/api/reviews/pr/:owner/:repo/:number` | All reviews for a specific PR |
| `GET` | `/api/stats/overview` | System-wide totals, status breakdown, average score, severity counts |
| `GET` | `/api/stats/developers` | Leaderboard of tracked developers |
| `GET` | `/api/stats/developer/:username` | Per-developer pattern stats |
| `GET` | `/api/stats/repo/:owner/:repo` | Per-repository stats |
| `GET` | `/api/dlq` | List dead-lettered jobs (`?status=pending|retried|resolved|discarded|all`) |
| `GET` | `/api/dlq/:id` | Single dead-letter record |
| `POST` | `/api/dlq/:id/retry` | Re-enqueue a dead-lettered job |
| `POST` | `/api/dlq/:id/discard` | Mark a dead-lettered job as discarded |
| `GET` | `/api/health` | Health check |

## Retry & dead-letter behavior

- Every review job is created with `attempts: 3` and `backoff: { type: 'exponential', delay: 5000 }` (5s, 10s, 20s between attempts).
- If a job fails after all 3 attempts, `reviewWorker.js`'s `failed` handler pushes it onto the `code-review-dlq` queue.
- `dlqWorker.js` consumes that queue and writes a `DeadLetterJob` document to MongoDB (original job data, failure reason, stack trace, attempts made), and marks the corresponding `Review` as `failed`.
- Use `GET /api/dlq` to see what's stuck, then `POST /api/dlq/:id/retry` to push the original job back onto the main queue with a fresh set of retry attempts.

## Notes on the Claude integration

`claudeService.js` sends the PR diff (capped per `GITHUB_MAX_FILE_DIFF_SIZE` / `GITHUB_MAX_FILES_PER_REVIEW`) with a system prompt instructing Claude to return a single structured JSON object: overall summary, a 0–100 score, and per-file issues (line, severity, category, message, suggestion). The response is parsed defensively (strips markdown fences, extracts the JSON object) so a malformed model response degrades gracefully instead of crashing the job.
