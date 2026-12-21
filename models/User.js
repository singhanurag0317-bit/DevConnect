const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { ROLES } = require('../services/matchingService');

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Name is required'],
        trim: true
    },
    email: {
        type: String,
        required: [true, 'Email is required'],
        unique: true,
        lowercase: true,
        trim: true
    },
    password: {
        type: String,
        required: [true, 'Password is required'],
        minlength: 6
    },
    authVersion: {type:Number,default:0},
    emailVerifiedAt: {type:Date,default:null},
    verificationTokenHash: {type:String,select:false},
    verificationExpiresAt: {type:Date,select:false},
    resetTokenHash: {type:String,select:false},
    resetExpiresAt: {type:Date,select:false},
    bio: { type: String, default: '', maxlength: 500 },
    headline: { type: String, default: '', maxlength: 100 },
    skills: { type: [String], default: [], validate: values => values.length <= 30 && values.every(s => s.length <= 24) },
    preferredRole: { type: String, default: '', enum: ['', ...ROLES] },
    weeklyHours: { type: Number, default: null, min: 0, max: 40, validate: value => value === null || Number.isInteger(value) },
    githubUrl: { type: String, default: '', maxlength: 300 },
    linkedinUrl: { type: String, default: '', maxlength: 300 },
    portfolioUrl: { type: String, default: '', maxlength: 300 },
    education: { type: String, default: '', maxlength: 120 },
    experience: { type: String, default: '', maxlength: 500 },
    location: { type: String, default: '', maxlength: 100 },
    profileVisibility: { type: String, default: 'public', enum: ['public', 'private'] }
}, { timestamps: true });

// Exact directory filters use compound indexes in keyset order.
userSchema.index({skills:1,_id:-1});
userSchema.index({preferredRole:1,_id:-1});
userSchema.index({verificationTokenHash:1},{sparse:true});
userSchema.index({resetTokenHash:1},{sparse:true});

userSchema.pre('save', async function() {
    if (!this.isModified('password')) return;

    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = async function(enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);