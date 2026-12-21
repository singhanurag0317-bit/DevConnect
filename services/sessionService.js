const {randomBytes,createHash}=require('node:crypto');
const jwt=require('jsonwebtoken');
const generateToken=require('../utils/generateToken');
const Session=require('../models/Session');
const User=require('../models/User');
const {validId}=require('./profileService');
const LIFE=7*24*60*60*1000;
const hash=value=>createHash('sha256').update(value).digest('hex');
const version=user=>Number.isInteger(user.authVersion)?user.authVersion:0;
function decode(token){
    if(typeof token!=='string')return null;
    try{
        const claims=jwt.verify(token,process.env.JWT_SECRET,{algorithms:['HS256']});
        return validId(claims?.id)&&typeof claims.sid==='string'&&/^[a-f0-9]{64}$/.test(claims.sid)?claims:null;
    }catch{return null;}
}
async function issue(user){
    const sid=randomBytes(32).toString('hex'),id=String(user._id);
    await Session.create({tokenHash:hash(sid),user:id,version:version(user),expiresAt:new Date(Date.now()+LIFE)});
    // Cap ordinary login history; TTL independently removes expired sessions.
    const old=await Session.find({user:id}).sort({createdAt:-1,_id:-1}).skip(20).limit(200).select('_id').lean();
    if(old.length)await Session.deleteMany({_id:{$in:old.map(s=>s._id)},user:id});
    return generateToken(id,sid);
}
async function resolve(token){
    const claims=decode(token);if(!claims)return null;
    const session=await Session.findOne({tokenHash:hash(claims.sid),user:claims.id,expiresAt:{$gt:new Date()}}).select('version').lean();
    if(!session)return null;
    const user=await User.findById(claims.id).select('-password');
    return user&&version(user)===session.version?user:null;
}
async function revoke(token){
    const claims=decode(token);if(claims)await Session.deleteOne({tokenHash:hash(claims.sid),user:claims.id});
}
module.exports={LIFE,hash,decode,issue,resolve,revoke,version};
