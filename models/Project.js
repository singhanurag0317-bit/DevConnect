const mongoose = require('mongoose');
const { Schema } = mongoose;
const userRef = { type: Schema.Types.ObjectId, ref: 'User', required: true };

const projectSchema = new Schema({
    owner: userRef,
    title: { type: String, required: true, maxlength: 80 },
    pitch: { type: String, required: true, maxlength: 400 },
    skills: [String],
    requiredRole: { type: String, enum: require('../services/matchingService').ROLES },
    weeklyHours: { type: Number, min: 1, max: 40, validate: Number.isInteger },
    slots: { type: Number, required: true, min: 0, max: 10 },
    recruitingOpen: { type: Boolean, default: true },
    repositoryUrl: { type: String, default: '', maxlength: 300 },
    tasks: [{
        title: {type:String,required:true,maxlength:100},
        description: {type:String,default:'',maxlength:500},
        kind: {type:String,enum:['task','milestone'],default:'task'},
        status: {type:String,enum:['todo','doing','done'],default:'todo'},
        assignee: {type:Schema.Types.ObjectId,ref:'User',default:null},
        createdBy: userRef,
        dueDate: {type:Date,default:null},
        createdAt: {type:Date,default:Date.now}
    }],
    requests: [{
        applicant: userRef,
        message: { type: String, required: true, maxlength: 200 },
        status: { type: String, enum: ['pending', 'accepted', 'declined'], default: 'pending' },
        reviewedAt: Date,
        seenAt: Date
    }]
}, { timestamps: true });
projectSchema.index({ createdAt: -1, _id: -1 });
projectSchema.index({ owner: 1, createdAt: -1 });
projectSchema.index({ 'requests.applicant': 1, createdAt: -1 });
projectSchema.index({ owner: 1, 'requests.status': 1 });
module.exports = mongoose.model('Project', projectSchema);
