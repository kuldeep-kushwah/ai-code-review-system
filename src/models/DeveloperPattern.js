const mongoose = require('mongoose');

const { Schema } = mongoose;

const mistakeSchema = new Schema(
  {
    category: { type: String, required: true },
    description: { type: String, required: true },
    count: { type: Number, default: 1 },
    lastSeen: { type: Date, default: Date.now },
  },
  { _id: false }
);

const scoreHistorySchema = new Schema(
  {
    repository: { type: String, default: '' },
    prNumber: { type: Number, required: true },
    score: { type: Number, required: true },
    date: { type: Date, default: Date.now },
  },
  { _id: false }
);

const developerPatternSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, index: true },

    totalPRsReviewed: { type: Number, default: 0 },
    totalIssuesFound: { type: Number, default: 0 },

    issuesByCategory: {
      bug: { type: Number, default: 0 },
      security: { type: Number, default: 0 },
      performance: { type: Number, default: 0 },
      style: { type: Number, default: 0 },
      testing: { type: Number, default: 0 },
      maintainability: { type: Number, default: 0 },
      other: { type: Number, default: 0 },
    },

    commonMistakes: { type: [mistakeSchema], default: [] },

    averageScore: { type: Number, default: null },
    scoreHistory: { type: [scoreHistorySchema], default: [] },

    repositories: { type: [String], default: [] },

    lastReviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('DeveloperPattern', developerPatternSchema);
