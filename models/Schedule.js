const mongoose = require('mongoose');

const ScheduleSchema = new mongoose.Schema({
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
  date: {
    type: String,
    required: true
  },
  time: {
    type: String,
    required: true
  },
  stadium: {
    type: String,
    required: true
  },
  is_played: {
    type: Boolean,
    default: false
  },
  score_a: {
    type: Number,
    default: null
  },
  score_b: {
    type: Number,
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.models.Schedule || mongoose.model('Schedule', ScheduleSchema);
