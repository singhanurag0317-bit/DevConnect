const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const jwt = require('jsonwebtoken');
const app = require('../app');
const User = require('../models/User');
const Post = require('../models/Post');
const auth = require('../services/authService');
const Session = require('../models/Session');
const { PUBLIC_FIELDS } = require('../services/profileService');

const id = '1234567890abcdef12345678';
process.env.JWT_SECRET = 'local-test-secret-not-for-production-123456';

test('credential validation normalizes email and rejects arrays, objects and truncated bcrypt passwords', () => {
    assert.deepEqual(auth.credentials({name:'  Alex ',email:' A@Example.Test ',password:'password9'}, true),
        {name:'Alex',email:'a@example.test',password:'password9'});
    for (const email of [{$ne:null}, ['a@example.test'], 'invalid']) {
        assert.throws(() => auth.credentials({email,password:'password9'}), {status:400});
    }
    assert.throws(() => auth.credentials({name:'Alex',email:'a@example.test',password:'😀'.repeat(19)}, true), {status:400});
    assert.throws(() => auth.credentials({name:'Alex',email:'a@example.test',password:'short'}, true), {status:400});
});

test('duplicate database key is converted into a safe conflict', async t => {
    t.mock.method(User,'create',async () => {throw Object.assign(new Error('private details'),{code:11000});});
    await assert.rejects(auth.register({name:'Alex',email:'alex@example.test',password:'password9'}),
        {status:409,message:'Email already registered.'});
});

test('HTTP auth, cookie and public-profile regression checks (mocked persistence)', async t => {
    const user = {_id:id,name:'Alex',email:'alex@example.test',password:'private-hash',bio:'Developer',
        comparePassword: async candidate => candidate === 'password9'};
    let query;
    t.mock.method(Session,'create',async data=>data);
    const chain={sort:()=>chain,skip:()=>chain,limit:()=>chain,select:()=>chain,lean:async()=>[]};
    t.mock.method(Session,'find',()=>chain);
    t.mock.method(Session,'findOne',()=>({select:()=>({lean:async()=>({version:0})})}));
    t.mock.method(Session,'deleteOne',async()=>({deletedCount:1}));
    t.mock.method(User,'findOne',async filter => {query=filter; return user;});
    t.mock.method(User,'findById',() => ({select:async fields => {
        if (fields === '-password') return null; // simulate account deleted after token issuance
        assert.equal(fields,PUBLIC_FIELDS);
        return {_id:id,name:user.name,bio:user.bio};
    }}));
    t.mock.method(Post,'find',() => {
        const chain = { sort:()=>chain, limit:()=>chain, select:()=>chain, populate:(path,fields)=>{
            assert.equal(fields,'name'); return chain;
        }, lean:async()=>[{title:'note',author:{name:'Alex'}}] };
        return chain;
    });
    const server = app.listen(0,'127.0.0.1');
    await once(server,'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = 'http://127.0.0.1:'+server.address().port;
    const send = (path,method='GET',body,headers={}) => fetch(base+path,{method,redirect:'manual',headers:{
        ...headers,...(body ? {'content-type':'application/json'} : {})},body:body && JSON.stringify(body)});
    let response = await send('/api/auth/login','POST',{email:{$ne:null},password:'password9'});
    assert.equal(response.status,400);
    assert.equal(query,undefined);
    response = await send('/api/auth/login','POST',{email:' ALEX@EXAMPLE.TEST ',password:'password9'});
    assert.equal(response.status,200);
    assert.deepEqual(query,{email:'alex@example.test'});
    const cookie=response.headers.get('set-cookie');
    assert.match(cookie,/HttpOnly/i);
    assert.match(cookie,/SameSite=Lax/i);
    assert.doesNotMatch(JSON.stringify(await response.json()),/private-hash/);
    response=await send('/api/auth/login','POST',{email:'alex@example.test',password:'wrong'});
    assert.equal(response.status,401);
    response=await send('/api/auth/logout','POST',{}, {origin:'https://other.example'});
    assert.equal(response.status,403);
    response=await send('/api/auth/logout','POST',{}, {origin:base});
    assert.match(response.headers.get('set-cookie'),/token=;/);
    response=await send('/auth/logout');
    assert.equal(response.headers.get('set-cookie'),null);
    const token=jwt.sign({id,sid:'a'.repeat(64)},process.env.JWT_SECRET,{algorithm:'HS256'});
    response=await send('/api/posts','POST',{title:'test',content:'hidden'},{cookie:'token='+token});
    assert.equal(response.status,401);
    response=await send('/api/users/'+id);
    assert.equal(response.status,200);
    assert.doesNotMatch(JSON.stringify(await response.json()),/email|password|private-hash/);
    response=await send('/api/posts');
    assert.equal(response.status,200);
    assert.doesNotMatch(JSON.stringify(await response.json()),/email|password/);
    const demo=await send('/projects/demo?skills=SQL,python');
    assert.equal(demo.status,200);
    const html=await demo.text();
    assert.ok(html.indexOf('Transit data lab') < html.indexOf('Campus atlas'));
});
