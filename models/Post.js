const mongoose = require('mongoose');

const postSchema = new mongoose.Schema({
    title: {
        type: String,
        required: [true, 'Title is required'],
        trim: true,
        maxlength: 160
    },
    content: {
        type: String,
        required: [true, 'Content is required'],
        maxlength: 20000
    },
    author: {
        type: mongoose.Schema.Types.ObjectId, // stores a reference to a User
        ref: 'User',                           // tells Mongoose which model to reference
        required: true
    },
    comments: [{
        author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        content: { type: String, required: true, maxlength: 1000 },
        createdAt: { type: Date, default: Date.now }
    }],
    likes: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }]
}, { timestamps: true });

postSchema.index({ author: 1, _id: -1 });
module.exports = mongoose.model('Post', postSchema);