const test=require('node:test');
const assert=require('node:assert/strict');
const {profileUpdate,canViewProfile,PUBLIC_FIELDS}=require('../services/profileService');
const User=require('../models/User');

test('profile allowlists only editable fields and normalizes developer preferences',()=>{
    const value=profileUpdate({name:' Alex ',skills:[' React ','react','Git'],preferredRole:'Frontend',
        weeklyHours:'0',email:'attacker@example.test',password:'not allowed',admin:true});
    assert.deepEqual(value,{name:'Alex',skills:['react','git'],preferredRole:'Frontend',weeklyHours:0});
    assert.deepEqual(profileUpdate({weeklyHours:''}),{weeklyHours:null});
    assert.deepEqual(profileUpdate({bio:'new bio'}),{bio:'new bio'});
    assert.doesNotMatch(PUBLIC_FIELDS,/email|password/);
});

test('rejects untrusted objects, excess skills, invalid role and unsafe link URLs',()=>{
    for(const input of [{name:{$ne:''}},{skills:[{}]},{skills:'x'.repeat(25)},{preferredRole:'fake'},
        {weeklyHours:-1},{weeklyHours:2.5},{profileVisibility:'everyone'},
        {githubUrl:'https://github.example.com/alex'},{linkedinUrl:'javascript:alert(1)'},{portfolioUrl:'https://user:password@example.com'}]) {
        assert.throws(()=>profileUpdate(input));
    }
    assert.deepEqual(profileUpdate({githubUrl:'https://github.com/alex',linkedinUrl:'https://www.linkedin.com/in/alex',portfolioUrl:'https://alex.example.test'}),
        {githubUrl:'https://github.com/alex',linkedinUrl:'https://www.linkedin.com/in/alex',portfolioUrl:'https://alex.example.test/'});
});

test('private profile is owner-only, public profile available without session',()=>{
    const account={_id:'123',profileVisibility:'private'};
    assert.equal(canViewProfile(account,null),false);
    assert.equal(canViewProfile(account,{_id:'456'}),false);
    assert.equal(canViewProfile(account,{_id:'123'}),true);
    assert.equal(canViewProfile({...account,profileVisibility:'public'},null),true);
    assert.equal(canViewProfile(null,{_id:'123'}),false);
});

test('legacy schema defaults and saved preferences validate without database',async()=>{
    const account=new User({name:'Alex',email:'alex@example.test',password:'password9'});
    await account.validate();
    assert.deepEqual([...account.skills],[]);
    assert.equal(account.weeklyHours,null);
    account.set(profileUpdate({skills:'React, Git',preferredRole:'Frontend',weeklyHours:4}));
    await account.validate();
    assert.deepEqual([...account.skills],['react','git']);
    assert.equal(account.weeklyHours,4);
});
