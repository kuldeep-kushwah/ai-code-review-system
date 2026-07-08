const mongoose = require('mongoose');

const { Schema } = mongoose;

const deadLetterJobSchema = new Schema(
  {
    originalQueue: { type: String, required: true },
    originalJobId: { type: String, required: true, index: true },
    jobName: { type: String, default: '' },
    data: { type: Schema.Types.Mixed, default: {} },
    reviewId: { type: Schema.Types.ObjectId, ref: 'Review', default: null },

    failedReason: { type: String, default: '' },
    stacktrace: { type: [String], default: [] },
    attemptsMade: { type: Number, default: 0 },

    status: {
      type: String,
      enum: ['pending', 'retried', 'resolved', 'discarded'],
      default: 'pending',
      index: true,
    },

    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('DeadLetterJob', deadLetterJobSchema);
