const test=require('node:test');
const assert=require('node:assert/strict');
const jwt=require('jsonwebtoken');
const {passwordInput,tokenInput,emailInput}=require('../services/accountService');
const {decode,hash}=require('../services/sessionService');
const mail=require('../services/mailService');
test('session JWT requires an opaque identifier and a validated user ID',()=>{
    process.env.JWT_SECRET='test-not-prod-12345678901234567890';
    const id='1234567890abcdef12345678',sid='a'.repeat(64);
    const signed=jwt.sign({id,sid},process.env.JWT_SECRET,{algorithm:'HS256',expiresIn:60});
    assert.equal(decode(signed).sid,sid);
    assert.equal(decode(jwt.sign({id},process.env.JWT_SECRET)),null);
    assert.equal(decode(jwt.sign({id,sid},process.env.JWT_SECRET,{expiresIn:-1})),null);
    assert.equal(decode(signed+'broken'),null);
    assert.equal(hash(sid).length,64);
});
test('account recovery validates password bytes, bearer-token format and email',()=>{
    assert.equal(passwordInput('password-123'),'password-123');
    assert.throws(()=>passwordInput('😀'.repeat(19)),{status:400});
    assert.throws(()=>passwordInput('short'),{status:400});
    assert.throws(()=>tokenInput({$ne:null}),{status:400});
    assert.equal(tokenInput('a'.repeat(64)),hash('a'.repeat(64)));
    assert.equal(emailInput(' USER@EXAMPLE.TEST '),'user@example.test');
    assert.throws(()=>emailInput(['a@example.test']),{status:400});
    assert.equal(mail.configured({}),false);
    assert.equal(mail.configured({RESEND_API_KEY:'fake',MAIL_FROM:'mail@example.test'}),true);
    assert.equal(mail.configured({SMTP_HOST:'host',SMTP_USER:'user',SMTP_PASS:'pass',MAIL_FROM:'from@example.test',SMTP_PORT:'25'}),false);
});

test('Brevo configuration requires both a key and a valid sender address',()=>{
    assert.equal(mail.configured({BREVO_API_KEY:'fake'}),false);
    assert.equal(mail.configured({BREVO_API_KEY:'fake',BREVO_SENDER_EMAIL:'DevConnect <sender@example.test>'}),false);
    assert.equal(mail.configured({BREVO_API_KEY:'fake',BREVO_SENDER_EMAIL:'sender@example.test'}),true);
    assert.equal(mail.configured({SMTP_HOST:'host',SMTP_USER:'user',SMTP_PASS:'pass',MAIL_FROM:'from@example.test'}),true);
});
function isolatedMailEnv(t,values){
    const keys=['RESEND_API_KEY','MAIL_FROM','BREVO_API_KEY','BREVO_SENDER_EMAIL','BREVO_SENDER_NAME',
        'SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASS'];
    const saved=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
    t.after(()=>{for(const key of keys){if(saved[key]===undefined)delete process.env[key];
        else process.env[key]=saved[key];}});
    for(const key of keys)delete process.env[key];
    Object.assign(process.env,values);
}
test('Brevo sends a single plain-text transactional message over HTTPS',async t=>{
    isolatedMailEnv(t,{BREVO_API_KEY:'test-key',BREVO_SENDER_EMAIL:'sender@example.test'});
    const send=t.mock.method(globalThis,'fetch',async()=>({ok:true,status:201}));
    const payload={to:'recipient@example.test',subject:'Confirm account',text:'Example message'};
    await mail.deliver(payload);
    assert.equal(send.mock.callCount(),1);
    const [url,options]=send.mock.calls[0].arguments;
    assert.equal(url,'https://api.brevo.com/v3/smtp/email');
    assert.equal(options.method,'POST');
    assert.deepEqual(options.headers,{'api-key':'test-key','Content-Type':'application/json'});
    assert.deepEqual(JSON.parse(options.body),{sender:{name:'DevConnect',email:'sender@example.test'},
        to:[{email:payload.to}],subject:payload.subject,textContent:payload.text});
    assert.ok(options.signal instanceof AbortSignal);
});
test('a rejected Brevo response exposes no provider payload and is not resent',async t=>{
    isolatedMailEnv(t,{BREVO_API_KEY:'test-key',BREVO_SENDER_EMAIL:'sender@example.test',
        SMTP_HOST:'host',SMTP_USER:'user',SMTP_PASS:'pass',MAIL_FROM:'sender@example.test'});
    const send=t.mock.method(globalThis,'fetch',async()=>({ok:false,status:403,
        json:()=>{throw Error('Provider response must not be read.');}}));
    await assert.rejects(mail.deliver({to:'recipient@example.test',subject:'Test',text:'Test'}),
        /^Error: Email provider rejected the message\.$/);
    assert.equal(send.mock.callCount(),1);
});
test('existing Resend HTTPS configuration keeps working',async t=>{
    isolatedMailEnv(t,{RESEND_API_KEY:'resend-test',MAIL_FROM:'sender@example.test',
        BREVO_API_KEY:'brevo-test',BREVO_SENDER_EMAIL:'sender@example.test'});
    const send=t.mock.method(globalThis,'fetch',async()=>({ok:true,status:200}));
    await mail.deliver({to:'recipient@example.test',subject:'Test',text:'Test'});
    assert.equal(send.mock.callCount(),1);
    const [url,options]=send.mock.calls[0].arguments;
    assert.equal(url,'https://api.resend.com/emails');
    assert.equal(options.headers.Authorization,'Bearer resend-test');
});
