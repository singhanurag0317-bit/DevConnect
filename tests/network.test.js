const test=require('node:test');
const assert=require('node:assert/strict');
const {pairKey,messageInput,otherPerson}=require('../services/networkService');
const {LiveEvents}=require('../services/liveEvents');
const a='1234567890abcdef12345678',b='1234567890abcdef12345679';
test('canonical connection pair, strict validation and bounded message body',()=>{
    assert.equal(pairKey(a,b),pairKey(b,a.toUpperCase()));
    assert.throws(()=>pairKey(a,a),{status:400});
    assert.throws(()=>pairKey(a,{$ne:null}),{status:400});
    assert.equal(messageInput({text:'  hello  '}),'hello');
    assert.throws(()=>messageInput({text:['bad']}),{status:400});
    assert.throws(()=>messageInput({text:'x'.repeat(2001)}),{status:400});
    assert.equal(otherPerson({requester:{_id:a},recipient:{_id:b}},a)._id,b);
});
test('live signals are isolated, bounded, payload-free and clean up',()=>{
    const live=new LiveEvents({maxClients:2,perUser:1});
    const sentA=[],sentB=[];
    const aClient={write:v=>{sentA.push(v);return true}},bClient={write:v=>{sentB.push(v);return true}};
    const releaseA=live.subscribe(a,aClient),releaseB=live.subscribe(b,bClient);
    assert.equal(live.subscribe(a,aClient),null);
    live.publish(a,a);assert.deepEqual(sentA,['event: refresh\ndata: {}\n\n']);assert.equal(sentB.length,0);
    releaseA();releaseA();assert.equal(live.total,1);
    releaseB();assert.equal(live.clients.size,0);
});
