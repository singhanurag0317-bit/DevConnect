const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const mongoose=require('mongoose');
const User=require('../models/User'),Post=require('../models/Post'),Message=require('../models/Message');
const {directoryFilters}=require('../services/directoryService');
const ObjectId=mongoose.Types.ObjectId;

test('bounded feed, author, conversation and skill-filter query plans', {timeout:60000}, async t=>{
    await mongoose.connect(process.env.TEST_MONGO_URI||'mongodb://127.0.0.1:27017',{
        dbName:'devconnect_perf_'+randomUUID(),serverSelectionTimeoutMS:4000
    });
    t.after(async()=>{await mongoose.connection.dropDatabase();await mongoose.disconnect()});
    await Promise.all([User,Post,Message].map(m=>m.init()));
    const author=new ObjectId(),otherAuthor=new ObjectId(),connection=new ObjectId(),otherConnection=new ObjectId();
    const now=new Date(),users=[],posts=[],messages=[];
    for(let i=0;i<2500;i++){
        const target=i%10===0;
        users.push({name:'Synthetic Developer '+i,email:'synthetic'+i+'@example.test',password:'not-a-real-password',profileVisibility:'public',skills:[target?'react':'java'],preferredRole:target?'Frontend':'Backend',createdAt:now});
        posts.push({author:target?author:otherAuthor,title:'Synthetic '+i,content:'Synthetic test record',likes:[],createdAt:now});
        messages.push({connection:target?connection:otherConnection,sender:author,recipient:otherAuthor,text:'Synthetic '+i,readAt:null,createdAt:now});
    }
    await Promise.all([User.collection.insertMany(users),Post.collection.insertMany(posts),Message.collection.insertMany(messages)]);
    const checks=[
        ['feed',Post.find({}).sort({_id:-1}).limit(21)],
        ['author',Post.find({author}).sort({_id:-1}).limit(21)],
        ['conversation',Message.find({connection}).sort({_id:-1}).limit(31)],
        ['developer skill',User.find(directoryFilters({skill:'react'}).filter).sort({_id:-1}).limit(21)],
        ['developer role',User.find(directoryFilters({role:'Frontend'}).filter).sort({_id:-1}).limit(21)]
    ];
    for(const [name,query] of checks){
        const plan=await query.explain('executionStats');
        const stats=plan.executionStats;
        const result={name,returned:stats.nReturned,scannedDocuments:stats.totalDocsExamined,scannedKeys:stats.totalKeysExamined,executionMs:stats.executionTimeMillis};
        console.log(JSON.stringify(result));
        assert.ok(stats.nReturned>=21,name);
        assert.ok(stats.totalDocsExamined<=100,name+' scanned excessive documents');
        assert.ok(stats.totalKeysExamined<=100,name+' scanned excessive index entries');
        assert.ok(stats.totalKeysExamined>=stats.nReturned,name+' did not use indexed access');
    }
});
