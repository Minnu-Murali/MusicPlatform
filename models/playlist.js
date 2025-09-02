const mongoose = require('mongoose');

const playlistSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  music: { type: mongoose.Schema.Types.ObjectId, ref: 'Music', required: true },
  addedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Playlist', playlistSchema);
