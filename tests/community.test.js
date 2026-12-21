const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { directoryFilters, DIRECTORY_FIELDS } = require('../services/directoryService');
const { postInput, commentInput } = require('../services/postService');
const { pageOptions, page } = require('../services/pagination');
const markdown = require('../services/markdownService');
const { limiter } = require('../middlewares/rateLimit');
const User = require('../models/User');
const app = require('../app');

test('directory is private-profile-safe, escapes regex and enforces input types', () => {
    const { filter, search } = directoryFilters({q:'a.*', skill:' React ',role:'Frontend'});
    assert.deepEqual(filter.profileVisibility,{$ne:'private'});
    assert.equal(filter.skills,'react');
    assert.equal(search.skill,'react');
    assert.ok(filter.$or[0].name.test('a.*'));
    assert.ok(!filter.$or[0].name.test('alice'));
    assert.doesNotMatch(DIRECTORY_FIELDS,/email|password|bio/);
    for (const q of [{q:{$ne:null}}, {skill:['react']},{role:'invalid'}]) assert.throws(()=>directoryFilters(q),{status:400});
});
test('keyset cursor is bounded, validates types and returns a next cursor only if needed', async () => {
    assert.throws(()=>pageOptions({limit:'1000'}),{status:400});
    assert.throws(()=>pageOptions({before:{$gt:0}}),{status:400});
    const id='1234567890abcdef12345678';
    let actual;
    const chain={sort:v=>{assert.deepEqual(v,{_id:-1});return chain},limit:v=>{assert.equal(v,2);return chain},lean:async()=>[{_id:id},{_id:'1234567890abcdef12345677'}]};
    const result=await page({find:filter=>{actual=filter;return chain}}, {name:'A'},pageOptions({limit:'1',before:id}));
    assert.deepEqual(actual,{name:'A',_id:{$lt:id}});
    assert.deepEqual(result,{items:[{_id:id}],nextCursor:id});
});
test('post and comment inputs reject injections, empty text and excessive sizes', () => {
    assert.deepEqual(postInput({title:' A ',content:' B ',author:'not allowed'}),{title:'A',content:'B'});
    assert.deepEqual(postInput({title:'New'},true),{title:'New'});
    for(const body of [{title:[],content:'B'},{title:'A',content:' '},{title:'A'.repeat(161),content:'B'}]) assert.throws(()=>postInput(body),{status:400});
    assert.throws(()=>commentInput({content:'x'.repeat(1001)}),{status:400});
});
test('Markdown supports fenced code, escapes HTML, blocks unsafe links and remote images', () => {
    const result=markdown('## Title\n\n**bold**\n\n```js\n<script>\n```\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1))\n\n![x](https://example.test/x)');
    assert.match(result,/<h2>Title<\/h2>/);
    assert.match(result,/<strong>bold<\/strong>/);
    assert.match(result,/<pre><code/);
    assert.doesNotMatch(result,/<script>|<img|href="javascript:/i);
});
test('rate limiter rejects excess traffic, resets and bounds new keys',()=>{
    let now=1000;
    const limit=limiter({max:2,windowMs:1000,capacity:1,clock:()=>now});
    const call=ip=>{
        let status=200;const res={set(){},status:s=>{status=s;return res},send(){}};
        limit({ip},res,()=>{});return status;
    };
    assert.equal(call('one'),200);assert.equal(call('one'),200);assert.equal(call('one'),429);
    assert.equal(call('two'),503);now+=1001;assert.equal(call('two'),200);
});
test('directory page/API both render only selected public fields; health reports readiness',async t=>{
    const chain={sort:()=>chain,limit:()=>chain,select:fields=>{assert.equal(fields,DIRECTORY_FIELDS);return chain},lean:async()=>[{_id:'1234567890abcdef12345678',name:'<Alex>',skills:['react']}]};
    t.mock.method(User,'find',filter=>{assert.deepEqual(filter.profileVisibility,{$ne:'private'});return chain});
    const server=app.listen(0,'127.0.0.1'); await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));
    const base='http://127.0.0.1:'+server.address().port;
    let res=await fetch(base+'/developers?skill=React');
    assert.equal(res.status,200);assert.match(await res.text(),/&lt;Alex&gt;/);
    res=await fetch(base+'/api/users?skill=React');assert.equal(res.status,200);
    assert.doesNotMatch(JSON.stringify(await res.json()),/password|email/);
    assert.equal((await fetch(base+'/developers?limit=0')).status,400);
    assert.equal((await fetch(base+'/health')).status,503);
});
