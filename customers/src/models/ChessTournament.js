const mongoose = require('mongoose');

const participantSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: { type: String, required: true },
  points: { type: Number, default: 0 },
  wins: { type: Number, default: 0 },
  draws: { type: Number, default: 0 },
  losses: { type: Number, default: 0 }
});

const matchSchema = new mongoose.Schema({
  white: { type: participantSchema, default: null },
  black: { type: participantSchema, default: null },
  status: {
    type: String,
    enum: ['pending', 'playing', 'completed', 'bye'],
    default: 'pending'
  },
  result: {
    type: String,
    enum: ['w', 'b', 'draw', null],
    default: null
  },
  roomCode: { type: String, default: null },
  completedAt: { type: Date, default: null }
});

const roundSchema = new mongoose.Schema({
  number: { type: Number, required: true },
  matches: [matchSchema]
});

const tournamentSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 70 },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  maxPlayers: { type: Number, required: true, min: 2, max: 32 },
  status: {
    type: String,
    enum: ['open', 'in-progress', 'completed'],
    default: 'open'
  },
  participants: [participantSchema],
  rounds: [roundSchema],
  champion: {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: String
  },
  startedAt: Date,
  completedAt: Date
}, { timestamps: true });

tournamentSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('ChessTournament', tournamentSchema);
