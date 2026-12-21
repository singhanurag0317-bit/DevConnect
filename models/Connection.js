const mongoose = require('mongoose');
const { Schema } = mongoose;
const person = { type: Schema.Types.ObjectId, ref: 'User', required: true };
const schema = new Schema({
    pair: { type: String, required: true, unique: true, immutable: true },
    requester: person, recipient: person,
    status: { type: String, required: true, enum: ['pending','accepted','closed'], default: 'pending' }
}, { timestamps: true });
schema.index({ requester: 1, status: 1, _id: -1 });
schema.index({ recipient: 1, status: 1, _id: -1 });
module.exports = mongoose.model('Connection', schema);
