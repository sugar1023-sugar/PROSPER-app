const mongoose = require('mongoose');

const chessMatchSchema = new mongoose.Schema({
  white: {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    name: { type: String, required: true }
  },
  black: {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    name: { type: String, required: true }
  },
  result: {
    type: String,
    enum: ['w', 'b', 'draw'],
    required: true
  },
  roomCode: {
    type: String,
    default: null
  },
  moves: {
    type: [mongoose.Schema.Types.Mixed],
    default: []
  },
  pgn: {
    type: String,
    default: ''
  },
  termination: {
    type: String,
    enum: [
      'checkmate',
      'stalemate',
      'draw',
      'resignation',
      'timeout',
      'abandonment',
      'agreement',
      'unknown'
    ],
    default: 'unknown'
  },
  timeControl: {
    type: String,
    default: '10+0'
  },
  tournament: {
    tournamentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChessTournament',
      default: null
    },
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },
    title: {
      type: String,
      default: null
    }
  },
  completedAt: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

chessMatchSchema.index({ 'white.user_id': 1, completedAt: -1 });
chessMatchSchema.index({ 'black.user_id': 1, completedAt: -1 });
chessMatchSchema.index(
  { roomCode: 1 },
  { unique: true, sparse: true }
);
chessMatchSchema.index(
  { 'tournament.matchId': 1 },
  {
    unique: true,
    partialFilterExpression: { 'tournament.matchId': { $type: 'objectId' } }
  }
);

module.exports = mongoose.model('ChessMatch', chessMatchSchema);
