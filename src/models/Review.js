const mongoose = require('mongoose');

const { Schema } = mongoose;

const issueSchema = new Schema(
  {
    line: { type: Number, default: null },
    severity: {
      type: String,
      enum: ['critical', 'major', 'minor', 'info'],
      default: 'info',
    },
    category: {
      type: String,
      enum: ['bug', 'security', 'performance', 'style', 'testing', 'maintainability', 'other'],
      default: 'other',
    },
    message: { type: String, required: true },
    suggestion: { type: String, default: '' },
  },
  { _id: false }
);

const fileReviewSchema = new Schema(
  {
    filename: { type: String, required: true },
    status: { type: String, default: 'modified' },
    additions: { type: Number, default: 0 },
    deletions: { type: Number, default: 0 },
    changes: { type: Number, default: 0 },
    issues: { type: [issueSchema], default: [] },
  },
  { _id: false }
);

const reviewSchema = new Schema(
  {
    repository: {
      owner: { type: String, required: true, index: true },
      name: { type: String, required: true, index: true },
      fullName: { type: String, required: true, index: true },
    },
    pullRequest: {
      number: { type: Number, required: true, index: true },
      title: { type: String, default: '' },
      url: { type: String, default: '' },
      author: { type: String, default: '', index: true },
      branch: { type: String, default: '' },
      baseBranch: { type: String, default: '' },
    },
    commitSha: { type: String, default: '' },
    triggerAction: { type: String, default: '' },

    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'failed'],
      default: 'pending',
      index: true,
    },

    filesReviewed: { type: [fileReviewSchema], default: [] },
    summary: { type: String, default: '' },
    overallScore: { type: Number, min: 0, max: 100, default: null },

    severityCounts: {
      critical: { type: Number, default: 0 },
      major: { type: Number, default: 0 },
      minor: { type: Number, default: 0 },
      info: { type: Number, default: 0 },
    },

    aiModel: { type: String, default: '' },
    processingTimeMs: { type: Number, default: 0 },

    githubCommentId: { type: Number, default: null },
    githubCommentUrl: { type: String, default: '' },

    error: { type: String, default: '' },
    retryCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

reviewSchema.index({ 'repository.fullName': 1, 'pullRequest.number': 1, commitSha: 1 });
reviewSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Review', reviewSchema);
