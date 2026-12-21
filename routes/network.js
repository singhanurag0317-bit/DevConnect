const router=require('express').Router();
const auth=require('../middlewares/authMiddleware');
const network=require('../services/networkService');
const { live }=require('../services/liveEvents');
const requireLogin=(req,res,next)=>req.user?next():res.redirect('/auth/login');
const api=require('express').Router();
api.use(auth);
api.get('/summary',async(req,res)=>res.json(await network.inbox(req.user._id)));
api.get('/events',(req,res)=>{
    const release=live.subscribe(req.user._id,res);
    if(!release)return res.sendStatus(503);
    res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'});
    res.flushHeaders();
    res.write('retry: 3000\nevent: refresh\ndata: {}\n\n');
    const heartbeat=setInterval(()=>{if(!res.destroyed&&!res.writableEnded&&!res.write(': ping\n\n'))res.end()},15000);
    // Every reconnect revalidates authentication. Event contents carry no sensitive data.
    const expiry=setTimeout(()=>res.end(),60000);
    res.on('close',()=>{clearInterval(heartbeat);clearTimeout(expiry);release()});
});
api.get('/:id/messages',async(req,res)=>res.json(await network.listMessages(req.user._id,req.params.id,req.query)));
api.post('/:id/messages',async(req,res)=>res.status(201).json({message:await network.send(req.user._id,req.params.id,req.body)}));
api.post('/:id/read',async(req,res)=>{await network.markRead(req.user._id,req.params.id,req.body?.through);res.sendStatus(204)});

router.use(auth.getCurrentUser,requireLogin);
router.get('/',async(req,res)=>{
    const result=await network.listConnections(req.user._id,req.query);
    res.render('pages/network',{user:req.user,...result,summary:await network.inbox(req.user._id),otherPerson:network.otherPerson});
});
router.post('/request/:target',async(req,res)=>{
    await network.requestConnection(req.user._id,req.params.target);
    res.redirect(303,'/network');
});
router.post('/:id/action',async(req,res)=>{
    await network.act(req.user._id,req.params.id,req.body?.action);
    res.redirect(303,'/network');
});
router.get('/:id/messages',async(req,res)=>{
    const connection=await network.acceptedConnection(req.user._id,req.params.id,true);
    const result=await network.listMessages(req.user._id,req.params.id,req.query);
    res.render('pages/messages',{user:req.user,connection,peer:network.otherPerson(connection,req.user._id),...result,history:!!req.query.before});
});
router.post('/:id/messages',async(req,res)=>{
    await network.send(req.user._id,req.params.id,req.body);
    res.redirect(303,'/network/'+req.params.id+'/messages');
});
module.exports={router,api};
