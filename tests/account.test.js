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
