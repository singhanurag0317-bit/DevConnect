const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const app = require('../app');
const Project = require('../models/Project');

test('team matching, private requests and atomic last seat', async t => {
    process.env.JWT_SECRET = randomUUID();
    await mongoose.connect(process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017', {
        dbName: 'devconnect_test_' + randomUUID(), serverSelectionTimeoutMS: 4000
    });
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(async () => {
        server.close();
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    });
    const call = (path, cookie = '', body) => fetch('http://127.0.0.1:' + server.address().port + path, {
        redirect: 'manual', headers: { cookie }, method: body ? 'POST' : 'GET',
        body: body && new URLSearchParams(body)
    });
    const demo = await (await call('/projects/demo?skills=SQL,python')).text();
    assert.ok(demo.indexOf('Transit data lab') >= 0 && demo.indexOf('Transit data lab') < demo.indexOf('Campus atlas'));
    assert.equal((await call('/projects')).status, 302);
    async function login(name) {
        const account = { name, email: name + '@example.test', password: randomUUID() };
        await call('/auth/register', '', account);
        return (await call('/auth/login', '', account)).headers.get('set-cookie').split(';')[0];
    }
    const [owner, a, b] = await Promise.all(['Mira','Sam','Jo'].map(login));
    const data = { title: 'Build <it>', pitch: 'Testing', skills: 'React, react, SQL', slots: '1', requiredRole:'Frontend', weeklyHours:'4' };
    assert.equal((await call('/projects', owner, { ...data, slots: '0' })).status, 400);
    assert.equal((await call('/projects', owner, { ...data, weeklyHours: '4.5' })).status, 400);
    assert.equal((await call('/projects', owner, { ...data, requiredRole: 'Not a role' })).status, 400);
    assert.equal((await call('/projects', owner, data)).status, 303);
    const project = await Project.findOne();
    assert.deepEqual([...project.skills], ['react', 'sql']);
    assert.equal(project.requiredRole,'Frontend');
    assert.equal(project.weeklyHours,4);
    const explanation=await (await call('/projects?skills=React&role=Frontend&hours=2',a)).text();
    assert.match(explanation,/60% fit/);
    assert.match(explanation,/Skill gaps: sql/);
    const join = cookie => call('/projects/' + project.id + '/join', cookie, {message: 'Private note'});
    assert.equal((await join(owner)).status, 409);
    const duplicates = await Promise.all([join(a), join(a)]);
    assert.deepEqual(duplicates.map(r => r.status).sort(), [303, 409]);
    const publicView = await (await call('/projects', b)).text();
    assert.doesNotMatch(publicView, /Private note/);
    assert.match(publicView, /Build &lt;it&gt;/);
    await join(b);
    const html = await (await call('/projects?view=mine', owner)).text();
    assert.match(html, /Private note/);
    const [first, second] = (await Project.findOne()).requests;
    const accept = (cookie, request) => call('/projects/' + project.id + '/review/' + request.id, cookie, {decision:'accepted'});
    assert.equal((await accept(a, first)).status, 409);
    const result = await Promise.all([accept(owner, first), accept(owner, second)]);
    assert.deepEqual(result.map(r => r.status).sort(), [303, 409]);
    const saved = await Project.findOne();
    assert.equal(saved.slots, 0);
    assert.equal(saved.requests.filter(r => r.status === 'accepted').length, 1);
});
