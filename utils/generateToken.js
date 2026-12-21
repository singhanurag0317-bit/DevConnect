const jwt=require('jsonwebtoken');
// A signed cookie is valid only when its opaque session identifier also
// resolves to an unexpired, non-revoked session in the database.
module.exports=(userId,sid)=>{
    if(typeof sid!=='string'||!/^[a-f0-9]{64}$/.test(sid))throw Error('Session identifier required.');
    return jwt.sign({id:String(userId),sid},process.env.JWT_SECRET,{expiresIn:'7d',algorithm:'HS256'});
};
