// Read-only public deployment smoke test. Never creates a real account.
const assert=require('node:assert/strict');
const base=(process.env.SMOKE_URL||'http://localhost:5000').replace(/\/$/,'');
async function run(){
    const res=await fetch(base+'/health',{signal:AbortSignal.timeout(90000)});
    assert.equal(res.status,200);assert.equal((await res.json()).status,'ready');
    const demo=await fetch(base+'/projects/demo?skills=SQL,python',{signal:AbortSignal.timeout(20000)});
    assert.equal(demo.status,200);const html=await demo.text();
    assert.match(html,/Transit data lab/);assert.ok(html.indexOf('Transit data lab')<html.indexOf('Campus atlas'));
    const secured=await fetch(base+'/api/network/summary',{signal:AbortSignal.timeout(20000)});
    assert.equal(secured.status,401);
    assert.ok(demo.headers.get('content-security-policy'));
    console.log('Health, demo, authentication boundary and security-header smoke checks passed.');
}
run().catch(error=>{console.error(error.name,error.message);process.exitCode=1});
