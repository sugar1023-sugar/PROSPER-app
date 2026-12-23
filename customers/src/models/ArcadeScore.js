const mongoose = require('mongoose');

const arcadeScoreSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  game: {
    type: String,
    required: true,
    enum: ['snake', 'brain-blocks', 'chess']
  },
  score: {
    type: Number,
    required: true,
    min: 0,
    max: 1000000
  }
}, {
  timestamps: true
});

arcadeScoreSchema.index({ game: 1, score: -1, createdAt: 1 });

module.exports = mongoose.model('ArcadeScore', arcadeScoreSchema);
