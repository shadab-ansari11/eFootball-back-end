const mongoose = require('mongoose');

const HistorySchema = new mongoose.Schema({
  league_name: {
    type: String,
    required: true
  },
  winner_name: {
    type: String,
    required: true
  },
  winner_logo: {
    type: String,
    required: true
  },
  points: {
    type: Number,
    required: true
  },
  goals_for: {
    type: Number,
    required: true
  },
  goals_against: {
    type: Number,
    required: true
  },
  runner_up_name: {
    type: String
  },
  runner_up_logo: {
    type: String
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.models.History || mongoose.model('History', HistorySchema);
