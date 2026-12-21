const {resolve}=require('../services/sessionService');
const resolveUser=req=>resolve(req.cookies?.token);
const requiresVerification=(req)=>process.env.REQUIRE_EMAIL_VERIFICATION==='true'&&req.user&&!req.user.emailVerifiedAt&&
    ['POST','PUT','PATCH','DELETE'].includes(req.method)&&!req.originalUrl.startsWith('/account/');
const verificationError=(req,res)=>req.originalUrl.startsWith('/api/')?res.status(403).json({message:'Verify your email before changing community data.'}):res.redirect(303,'/account');


const protect = async (req, res, next) => {
    req.user = await resolveUser(req);
    if (req.user) res.set('Cache-Control','private, no-store');
    if (!req.user) return res.status(401).json({ message: 'Not authorized' });
    if(requiresVerification(req))return verificationError(req,res);
    next();
};

const getCurrentUser = async (req, res, next) => {
    req.user = await resolveUser(req);
    if (req.user) res.set('Cache-Control','private, no-store');
    if(requiresVerification(req))return verificationError(req,res);
    next();
};

module.exports = protect;
module.exports.getCurrentUser = getCurrentUser;
