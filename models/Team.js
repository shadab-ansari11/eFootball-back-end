const mongoose = require('mongoose');

const TeamSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  logo: {
    type: String,
    required: true
  },
  played: { type: Number, default: 0 },
  won: { type: Number, default: 0 },
  draw: { type: Number, default: 0 },
  lost: { type: Number, default: 0 },
  goals_for: { type: Number, default: 0 },
  goals_against: { type: Number, default: 0 },
  points: { type: Number, default: 0 },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// To ensure unique case-insensitive team names
TeamSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

module.exports = mongoose.models.Team || mongoose.model('Team', TeamSchema);
