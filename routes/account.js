const router=require('express').Router();
const auth=require('../middlewares/authMiddleware');
const account=require('../services/accountService');
const mail=require('../services/mailService');
const session=require('../services/authService');
const requireLogin=(req,res,next)=>req.user?next():res.redirect('/auth/login');
const { limiter }=require('../middlewares/rateLimit');
const emailLimit=limiter({max:5,windowMs:15*60_000});
// Origin-only referrers keep verification/reset tokens out of Referer while
// allowing the browser to include a non-opaque Origin on same-origin form POSTs.
// Do not weaken the application's cross-origin request guard.
router.use((req,res,next)=>{res.set({'Cache-Control':'no-store','Referrer-Policy':'strict-origin'});next()});
router.get('/',auth.getCurrentUser,requireLogin,(req,res)=>res.render('pages/account',{user:req.user,mailConfigured:mail.configured(),notice:null}));
router.post('/verify/send',emailLimit,auth.getCurrentUser,requireLogin,async(req,res)=>{
    await account.requestVerification(req.user);
    res.render('pages/account',{user:req.user,mailConfigured:mail.configured(),notice:'If your email is not verified, check your inbox.'});
});
router.get('/verify',(req,res)=>res.render('pages/accountAction',{mode:'verify',token:typeof req.query.token==='string'?req.query.token:'',notice:null}));
router.post('/verify',emailLimit,async(req,res)=>{await account.verify(req.body?.token);res.render('pages/accountAction',{mode:'done',notice:'Email verified. Sign in to continue.'})});
router.get('/forgot',(req,res)=>res.render('pages/accountAction',{mode:'forgot',notice:null}));
router.post('/forgot',emailLimit,async(req,res)=>{
    // SMTP failures are intentionally not disclosed to the requester (including
    // whether a matching address exists). Operator logs contain no recipient.
    try{await account.requestReset(req.body?.email)}catch(err){
        if(err.status)throw err;
        console.error('Password recovery email could not be sent.');
    }
    res.render('pages/accountAction',{mode:'forgot',notice:'If an account matches, password reset instructions will be sent to its email.'});
});
router.get('/reset',(req,res)=>res.render('pages/accountAction',{mode:'reset',token:typeof req.query.token==='string'?req.query.token:'',notice:null}));
router.post('/reset',emailLimit,async(req,res)=>{
    await account.resetPassword(req.body?.token,req.body?.password);
    await session.clearSession(req,res);
    res.render('pages/accountAction',{mode:'done',notice:'Password reset. Sign in using your new password.'});
});
router.post('/password',emailLimit,auth.getCurrentUser,requireLogin,async(req,res)=>{
    await account.changePassword(req.user,req.body?.current,req.body?.password);
    await session.clearSession(req,res);
    res.render('pages/accountAction',{mode:'done',notice:'Password changed. All previous sessions are invalidated. Sign in again.'});
});
module.exports=router;
