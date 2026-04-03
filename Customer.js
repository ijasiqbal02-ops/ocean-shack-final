const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  session_id: { type: String, required: true, unique: true }
}, { timestamps: true });

module.exports = mongoose.model('Customer', customerSchema);
