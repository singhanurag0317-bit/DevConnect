const Connection = require('../models/Connection');
const Message = require('../models/Message');
const User = require('../models/User');
const Project = require('../models/Project');
const { validId } = require('./profileService');
const { InputError, pageOptions, page } = require('./pagination');
const { live } = require('./liveEvents');
const DAY = 86400000;

function pairKey(first, second) {
    const a = String(first).toLowerCase(), b = String(second).toLowerCase();
    if (!validId(a) || !validId(b) || a === b) throw new InputError('Choose another developer.');
    return [a,b].sort().join(':');
}
const participant = user => ({ $or: [{ requester: user }, { recipient: user }] });
const otherPerson = (connection, user) => String(connection.requester?._id || connection.requester) === String(user)
    ? connection.recipient : connection.requester;
const notify = c => live.publish(c.requester, c.recipient);
function messageInput(body) {
    if (typeof body?.text !== 'string' || !body.text.trim() || body.text.trim().length > 2000)
        throw new InputError('Enter a message of 1–2000 characters.');
    return body.text.trim();
}
async function relation(first, second) {
    return Connection.findOne({ pair: pairKey(first,second) }).lean();
}
async function requestConnection(user, target) {
    const pair = pairKey(user,target);
    if (!await User.exists({ _id: target, profileVisibility: { $ne: 'private' } }))
        throw new InputError('Developer not found.',404);
    const now = new Date();
    const reopened = await Connection.findOneAndUpdate({ pair, status:'closed', updatedAt:{$lte:new Date(now.getTime()-DAY)} },
        { $set:{ requester:user,recipient:target,status:'pending' } },{new:true,runValidators:true});
    if (reopened) { notify(reopened); return reopened; }
    try {
        const c = await Connection.create({ pair, requester:user, recipient:target });
        notify(c); return c;
    } catch(err) {
        if (err.code === 11000) throw new InputError('Connection already exists, or was closed within 24 hours.',409);
        throw err;
    }
}
async function act(user, id, action) {
    if (!validId(id)) throw new InputError('Connection not found.',404);
    let filter, status;
    if (action === 'accept') { filter={recipient:user,status:'pending'};status='accepted'; }
    else if (action === 'decline') { filter={recipient:user,status:'pending'};status='closed'; }
    else if (action === 'cancel') { filter={requester:user,status:'pending'};status='closed'; }
    else if (action === 'remove') { filter={...participant(user),status:'accepted'};status='closed'; }
    else throw new InputError('Invalid action.');
    const c = await Connection.findOneAndUpdate({_id:id,...filter},{$set:{status}},{new:true,runValidators:true});
    if (!c) throw new InputError('Connection action unavailable.',409);
    notify(c); return c;
}
async function listConnections(user, query) {
    const {items,nextCursor} = await page(Connection,{...participant(user),status:{$in:['pending','accepted']}},
        pageOptions(query),'requester recipient status createdAt updatedAt',['requester recipient','name']);
    return {connections:items,nextCursor};
}
async function acceptedConnection(user, id, populate = false) {
    if (!validId(id)) throw new InputError('Conversation not found.',404);
    let q=Connection.findOne({_id:id,status:'accepted',...participant(user)});
    if (populate) q=q.populate('requester recipient','name');
    const c=await q;
    if (!c) throw new InputError('Conversation not found.',404);
    return c;
}
async function listMessages(user, id, query) {
    await acceptedConnection(user,id);
    const {items,nextCursor} = await page(Message,{connection:id},pageOptions(query,50,30),'sender recipient text readAt createdAt');
    return {messages:items.reverse(),nextCursor};
}
async function send(user,id,body) {
    const text=messageInput(body),c=await acceptedConnection(user,id),recipient=otherPerson(c,user);
    if (!await User.exists({_id:recipient})) throw new InputError('Recipient unavailable.',404);
    const message=await Message.create({connection:id,sender:user,recipient,text});
    notify(c);return message;
}
async function markRead(user,id,through) {
    const c=await acceptedConnection(user,id);
    if (!validId(through)) throw new InputError('Invalid message cursor.');
    if (!await Message.exists({_id:through,connection:id})) throw new InputError('Message not found.',404);
    const result=await Message.updateMany({connection:id,recipient:user,readAt:null,_id:{$lte:through}},{$set:{readAt:new Date()}});
    if(result.modifiedCount)notify(c);
}
async function inbox(user) {
    // Active conversations only. A connection removal immediately hides its unread messages.
    // Use aggregation rather than loading all connection IDs into a JavaScript array.
    const objectId = new (require('mongoose').Types.ObjectId)(String(user));
    const [pending, unread, projectNotices] = await Promise.all([
        Connection.countDocuments({recipient:user,status:'pending'}),
        Message.aggregate([
            {$match:{recipient:objectId,readAt:null}},
            {$lookup:{from:Connection.collection.name,localField:'connection',foreignField:'_id',as:'pair'}},
            {$match:{'pair.status':'accepted'}},{$count:'total'}
        ]),
        Project.aggregate([
            {$match:{$or:[{owner:objectId},{'requests.applicant':objectId}]}},
            {$unwind:'$requests'},
            {$match:{$or:[
                {owner:objectId,'requests.status':'pending'},
                {'requests.applicant':objectId,'requests.status':{$in:['accepted','declined']},'requests.reviewedAt':{$exists:true},'requests.seenAt':null}
            ]}},
            {$count:'total'}
        ])
    ]);
    return {pendingConnections:pending,unreadMessages:unread[0]?.total||0,projectNotices:projectNotices[0]?.total||0};
}
module.exports = {pairKey,participant,otherPerson,messageInput,relation,requestConnection,act,listConnections,acceptedConnection,listMessages,send,markRead,inbox};
