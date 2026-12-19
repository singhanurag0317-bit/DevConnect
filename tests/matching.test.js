const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { scoreProject, rankProjects, normalizeSkills } = require('../services/matchingService');
const app = require('../app');
const Project = require('../models/Project');

test('skill coverage uses normalized unique sets, missing skills and exact 3/4 coverage', () => {
    const project = { skills:['React','Node.js','MongoDB','Git','REACT'] };
    const developer = { skills: 'react, MongoDB, GIT, React, ' };
    const result = scoreProject(project, developer);
    assert.deepEqual(normalizeSkills(developer.skills), ['react','mongodb','git']);
    assert.deepEqual(result.matches, ['react','mongodb','git']);
    assert.deepEqual(result.missing, ['node.js']);
    assert.equal(result.score,75);
    assert.equal(result.breakdown[0].effectiveWeight,1);
});

test('weighted role and availability make a transparent score', () => {
    const project = {skills:['react','node.js','mongodb','git'],requiredRole:'Full stack',weeklyHours:8};
    const developer = {skills:['react','mongodb','git'],role:'Full stack',weeklyHours:4};
    const result = scoreProject(project, developer);
    assert.equal(result.score,77.5);
    assert.deepEqual(result.breakdown.map(x=>x.points),[52.5,20,5]);
    assert.equal(scoreProject(project,{...developer,weeklyHours:40}).score,82.5);
    assert.equal(scoreProject(project,{...developer,role:'Backend',weeklyHours:0}).score,52.5);
});

test('missing attributes are unknown rather than zero; zero availability is known', () => {
    assert.equal(scoreProject({skills:[]},{skills:['react']}).score,null);
    assert.equal(scoreProject({skills:['react']},{skills:[]}).score,null);
    assert.equal(scoreProject({skills:['react']},{skills:['python']}).score,0);
    assert.equal(scoreProject({weeklyHours:8},{weeklyHours:0}).score,0);
    assert.equal(scoreProject({weeklyHours:8},{weeklyHours:null}).score,null);
    assert.equal(scoreProject({requiredRole:'Backend'}, {role:'backend'}).score,100);
});

test('weights are configurable, unknown scores last, ties preserve recency order', () => {
    const candidate = {skills:['react'],role:'Backend'};
    const project = {skills:['react'],requiredRole:'Frontend'};
    assert.equal(scoreProject(project,candidate,{skills:25,role:75,availability:0}).score,25);
    assert.throws(()=>scoreProject(project,candidate,{skills:-1,role:1,availability:0}),/weights/);
    assert.deepEqual(rankProjects([{id:1,skills:[]},{id:2,skills:['react']},{id:3,skills:['react']}],candidate)
        .map(x=>x.id),[2,3,1]);
});

test('project requirements remain optional and enforce finite integer hours', async () => {
    const base = {owner:'1234567890abcdef12345678',title:'Test',pitch:'Test',skills:['react'],slots:1};
    await new Project(base).validate();
    await new Project({...base,requiredRole:'Frontend',weeklyHours:4}).validate();
    await assert.rejects(new Project({...base,weeklyHours:4.5}).validate(),/weeklyHours/);
    await assert.rejects(new Project({...base,requiredRole:'invalid'}).validate(),/requiredRole/);
});

test('public demo renders fit explanations and rejects malformed preference input', async t => {
    const server=app.listen(0,'127.0.0.1');
    await once(server,'listening');
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    const base='http://127.0.0.1:'+server.address().port;
    const response=await fetch(base+'/projects/demo?skills=React&role=Frontend&hours=2');
    assert.equal(response.status,200);
    const html=await response.text();
    assert.match(html,/60% fit/);
    assert.match(html,/Skill gaps: css/);
    assert.match(html,/Preferred role: 100.0% × 20.0% weight = 20.0 points/);
    assert.match(html,/not hiring probability/);
    assert.ok(html.indexOf('Campus atlas') < html.indexOf('Pull request digest'));
    assert.equal((await fetch(base+'/projects/demo?hours=-1')).status,400);
    assert.equal((await fetch(base+'/projects/demo?skills=React&skills=SQL')).status,400);
});
