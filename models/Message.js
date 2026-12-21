const mongoose = require('mongoose');
const { Schema } = mongoose;
const schema = new Schema({
    connection: { type: Schema.Types.ObjectId, ref: 'Connection', required: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, maxlength: 2000 },
    readAt: { type: Date, default: null }
}, { timestamps: true });
schema.index({ connection: 1, _id: -1 });
schema.index({ recipient: 1, readAt: 1, connection: 1, _id: -1 });
module.exports = mongoose.model('Message', schema);
