const router = require('express').Router();
const User = require('../models/User');
const { ROLES } = require('../services/matchingService');
const { PUBLIC_FIELDS, validId, profileUpdate, ProfileError, canViewProfile } = require('../services/profileService');

router.get('/', async (req,res) => {
    const result = await require('../services/directoryService').discover(req.query);
    const nextHref = result.nextCursor ? '/developers?' + new URLSearchParams({...result.search, before: result.nextCursor}) : null;
    res.render('pages/developers', {user:req.user, roles:ROLES, ...result, nextHref});
});

router.get('/me', (req,res) => req.user ? res.redirect('/developers/' + req.user._id) : res.redirect('/auth/login'));

router.get('/me/edit', (req,res) => {
    if (!req.user) return res.redirect('/auth/login');
    res.render('pages/profileEdit',{user:req.user,profile:req.user,roles:ROLES,error:null});
});

router.post('/me/edit', async (req,res,next) => {
    if (!req.user) return res.redirect('/auth/login');
    try {
        const update=profileUpdate(req.body);
        const user=await User.findByIdAndUpdate(req.user._id,{$set:update},{new:true,runValidators:true}).select(PUBLIC_FIELDS);
        if (!user) return res.sendStatus(404);
        res.redirect(303,'/developers/'+user._id);
    } catch (err) {
        if (err instanceof ProfileError) return res.status(400).render('pages/profileEdit',{user:req.user,profile:req.user,roles:ROLES,error:err.message});
        next(err);
    }
});

router.get('/:id', async (req,res) => {
    if (!validId(req.params.id)) return res.sendStatus(404);
    const profile=await User.findById(req.params.id).select(PUBLIC_FIELDS);
    if (!canViewProfile(profile,req.user)) return res.sendStatus(404);
    const own=String(profile._id)===String(req.user?._id);
    const connection=req.user&&!own ? await require('../services/networkService').relation(req.user._id,profile._id) : null;
    res.render('pages/profile',{user:req.user,profile,own,connection});
});
module.exports = router;
