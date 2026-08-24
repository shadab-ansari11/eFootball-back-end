const mongoose = require('mongoose');

const MatchSchema = new mongoose.Schema({
  team_a_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Team',
    required: true
  },
  team_b_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Team',
    required: true
  },
  score_a: {
    type: Number,
    required: true,
    min: 0
  },
  score_b: {
    type: Number,
    required: true,
    min: 0
  },
  date_played: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.models.Match || mongoose.model('Match', MatchSchema);
