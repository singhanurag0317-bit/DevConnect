const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const app = require('../app');
const User = require('../models/User');
const Post = require('../models/Post');

test('database-backed directory, editing, safe Markdown, comments, pagination and concurrent likes', async t => {
    process.env.JWT_SECRET = randomUUID();
    await mongoose.connect(process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017', {
        dbName: 'devconnect_community_' + randomUUID(), serverSelectionTimeoutMS: 4000
    });
    t.after(async()=>{await mongoose.connection.dropDatabase();await mongoose.disconnect()});
    await Promise.all([User.init(),Post.init()]);
    const server=app.listen(0,'127.0.0.1');await once(server,'listening');
    t.after(()=>new Promise(r=>server.close(r)));
    const base='http://127.0.0.1:'+server.address().port;
    const call=(path,cookie='',method='GET',body)=>fetch(base+path,{method,redirect:'manual',
        headers:{cookie,...(body?{'content-type':'application/json'}:{})},body:body&&JSON.stringify(body)});
    async function account(name,visibility){
        const email=name.toLowerCase()+'@example.test',password=randomUUID();
        const user=await User.create({name,email,password,profileVisibility:visibility,skills:['react'],headline:'Engineer'});
        const response=await call('/api/auth/login','','POST',{email,password});
        assert.equal(response.status,200);
        return {user,cookie:response.headers.get('set-cookie').split(';')[0]};
    }
    const [owner,other]=await Promise.all([account('PublicAlice','public'),account('PrivateBob','private')]);
    let response=await call('/api/users?skill=React',other.cookie);
    assert.equal(response.status,200);
    let directory=await response.json();
    assert.deepEqual(directory.developers.map(d=>d.name),['PublicAlice']);
    assert.doesNotMatch(JSON.stringify(directory),/example.test|password|PrivateBob/);
    response=await call('/developers?skill=react',owner.cookie);
    assert.match(await response.text(),/PublicAlice/);
    assert.equal((await call('/api/posts',owner.cookie,'POST',{title:{$ne:null},content:'Test'})).status,400);
    response=await call('/api/posts',owner.cookie,'POST',{title:'Hello',content:'**Bold** <script>alert(1)</script>'});
    assert.equal(response.status,201);
    const post=(await response.json()).post;
    assert.equal((await call('/post/'+post._id+'/edit',other.cookie)).status,403);
    assert.equal((await call('/post/'+post._id+'/edit',owner.cookie)).status,200);
    assert.equal((await call('/api/posts/'+post._id,other.cookie,'PUT',{title:'Unauthorized'})).status,403);
    assert.equal((await call('/post/'+post._id+'/edit',owner.cookie,'POST',{title:'Edited',content:'**Bold** <script>alert(1)</script>'})).status,303);
    const like=()=>call('/api/posts/'+post._id+'/like',other.cookie,'PUT',{liked:true});
    assert.deepEqual((await Promise.all([like(),like()])).map(r=>r.status),[204,204]);
    assert.equal((await Post.findById(post._id)).likes.length,1);
    assert.equal((await call('/api/posts/'+post._id+'/like',other.cookie,'PUT',{liked:false})).status,204);
    assert.equal((await Post.findById(post._id)).likes.length,0);
    assert.equal((await call('/api/posts/'+post._id+'/comments',other.cookie,'POST',{content:'<img onerror=alert(1)>'})).status,201);
    const saved=await Post.findById(post._id),id=saved.comments[0]._id;
    const html=await (await call('/post/'+post._id,other.cookie)).text();
    assert.match(html,/<strong>Bold<\/strong>/);
    assert.match(html,/&lt;img onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(html,/<script>alert\(1\)|<img onerror=/);
    assert.equal((await call('/api/posts/'+post._id+'/comments/'+id,owner.cookie,'DELETE')).status,404);
    assert.equal((await call('/api/posts/'+post._id+'/comments/'+id,other.cookie,'DELETE')).status,204);
    await Post.create({title:'Second',content:'Content',author:owner.user._id});
    const p1=await (await call('/api/posts?limit=1')).json();
    assert.equal(p1.posts.length,1);assert.ok(p1.nextCursor);
    const p2=await (await call('/api/posts?limit=1&before='+p1.nextCursor)).json();
    assert.equal(p2.posts.length,1);assert.notEqual(p1.posts[0]._id,p2.posts[0]._id);assert.equal(p2.nextCursor,null);
    assert.equal((await call('/health')).status,200);
});
