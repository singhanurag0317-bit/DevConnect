const {randomBytes}=require('node:crypto');
const bcrypt=require('bcryptjs');
const User=require('../models/User');
const {hash}=require('./sessionService');
const mail=require('./mailService');
const {InputError}=require('./pagination');
const TOKEN=/^[a-f0-9]{64}$/;
const newToken=()=>randomBytes(32).toString('hex');
function passwordInput(value){
    if(typeof value!=='string'||value.length<8||Buffer.byteLength(value,'utf8')>72)
        throw new InputError('Use at least 8 characters and at most 72 UTF-8 bytes.');
    return value;
}
function tokenInput(token){
    if(typeof token!=='string'||!TOKEN.test(token))throw new InputError('This link is invalid or expired.');
    return hash(token);
}
function emailInput(value){
    const email=typeof value==='string'?value.trim().toLowerCase():'';
    if(!email||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new InputError('Enter a valid email address.');
    return email;
}
async function requestVerification(user){
    if(!mail.configured())throw new InputError('Email delivery is not configured.',503);
    const token=newToken();
    const updated=await User.findOneAndUpdate({_id:user._id,emailVerifiedAt:null},{$set:{
        verificationTokenHash:hash(token),verificationExpiresAt:new Date(Date.now()+24*60*60*1000)
    }},{new:true}).select('email');
    if(!updated)return;
    const link=mail.origin()+'/account/verify?token='+token;
    await mail.deliver({to:updated.email,subject:'Verify your DevConnect email',text:'Confirm your DevConnect email address within 24 hours: '+link+'\nIf you did not request this, ignore the message.'});
}
async function verify(token){
    const result=await User.updateOne({verificationTokenHash:tokenInput(token),verificationExpiresAt:{$gt:new Date()},emailVerifiedAt:null},
        {$set:{emailVerifiedAt:new Date()},$unset:{verificationTokenHash:1,verificationExpiresAt:1}});
    if(!result.modifiedCount)throw new InputError('This link is invalid or expired.');
}
async function requestReset(email){
    const address=emailInput(email);
    if(!mail.configured())throw new InputError('Password recovery is not configured.',503);
    const token=newToken(),user=await User.findOneAndUpdate({email:address},{$set:{resetTokenHash:hash(token),resetExpiresAt:new Date(Date.now()+30*60*1000)}},{new:true}).select('email');
    if(!user)return;
    const link=mail.origin()+'/account/reset?token='+token;
    await mail.deliver({to:user.email,subject:'Reset your DevConnect password',text:'Choose a new DevConnect password within 30 minutes: '+link+'\nIf you did not request this, ignore the message.'});
}
async function resetPassword(token,newPassword){
    const tokenHash=tokenInput(token),password=await bcrypt.hash(passwordInput(newPassword),12);
    const result=await User.updateOne({resetTokenHash:tokenHash,resetExpiresAt:{$gt:new Date()}},
        {$set:{password},$inc:{authVersion:1},$unset:{resetTokenHash:1,resetExpiresAt:1}});
    if(!result.modifiedCount)throw new InputError('This link is invalid or expired.');
}
async function changePassword(user,current,newPassword){
    if(typeof current!=='string'||!current||Buffer.byteLength(current,'utf8')>1024)throw new InputError('Enter your current password.');
    const candidate=passwordInput(newPassword);
    const account=await User.findById(user._id).select('password authVersion');
    if(!account||!await account.comparePassword(current))throw new InputError('Current password is incorrect.',403);
    const password=await bcrypt.hash(candidate,12),result=await User.updateOne({_id:user._id,password:account.password},
        {$set:{password},$inc:{authVersion:1},$unset:{resetTokenHash:1,resetExpiresAt:1}});
    if(!result.modifiedCount)throw new InputError('Password changed elsewhere. Sign in and try again.',409);
}
module.exports={passwordInput,tokenInput,emailInput,requestVerification,verify,requestReset,resetPassword,changePassword};
