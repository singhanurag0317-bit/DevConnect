const User = require('../models/User');
const { PUBLIC_FIELDS, validId, ProfileError, profileUpdate, canViewProfile } = require('../services/profileService');

exports.getUserProfile = async (req,res) => {
    if (!validId(req.params.id)) return res.status(404).json({message:'User not found'});
    const user = await User.findById(req.params.id).select(PUBLIC_FIELDS);
    if (!canViewProfile(user,req.user)) return res.status(404).json({message:'User not found'});
    res.json({user});
};

exports.updateUserProfile = async (req,res,next) => {
    if (req.params.id !== String(req.user._id)) return res.status(403).json({message:'Not authorized to update this profile'});
    try {
        const update = profileUpdate(req.body);
        const user = await User.findByIdAndUpdate(req.params.id,{$set:update},{new:true,runValidators:true}).select(PUBLIC_FIELDS);
        if (!user) return res.status(404).json({message:'User not found'});
        res.json({message:'Profile updated',user});
    } catch (err) {
        if (err instanceof ProfileError) return res.status(400).json({message:err.message});
        next(err);
    }
};
