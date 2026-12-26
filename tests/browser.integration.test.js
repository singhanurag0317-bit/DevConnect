const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {randomUUID}=require('node:crypto');
const {chromium}=require('playwright');
const mongoose=require('mongoose');
const app=require('../app'),User=require('../models/User'),Project=require('../models/Project'),Connection=require('../models/Connection'),Session=require('../models/Session'),Post=require('../models/Post'),Message=require('../models/Message');
test('browser walkthrough: sign in, publish, connect, message, collaborate, verify email and recover account',{timeout:120000},async t=>{
    process.env.JWT_SECRET=randomUUID();
    await mongoose.connect(process.env.TEST_MONGO_URI||'mongodb://127.0.0.1:27017',{dbName:'devconnect_browser_'+randomUUID(),serverSelectionTimeoutMS:4000});
    let server,browser;
    // Close browser/SSE connections before shutting down the server and database,
    // including when an assertion fails midway through the walkthrough.
    t.after(async()=>{
        if(browser)await browser.close();
        if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
        await mongoose.connection.dropDatabase();await mongoose.disconnect();
    });
    await Promise.all([User,Project,Connection,Session,Post,Message].map(m=>m.init()));
    server=app.listen(0,'127.0.0.1');await once(server,'listening');
    const base='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH&&{executablePath:process.env.CHROMIUM_PATH}),args:['--no-sandbox']});
    const password='test-password123';
    const alice=await User.create({name:'Alice',email:'alice@example.test',password,skills:['react'],preferredRole:'Frontend'});
    const bob=await User.create({name:'Bob',email:'bob@example.test',password,skills:['react'],preferredRole:'Frontend'});
    async function login(user,width){
        const ctx=await browser.newContext({viewport:{width,height:900}});
        const page=await ctx.newPage();
        await page.route(/https:\/\/fonts\./,route=>route.abort());
        await page.goto(base+'/auth/login');await page.locator('#email').fill(user.email);await page.locator('#password').fill(password);
        await Promise.all([page.waitForURL('**/dashboard'),page.getByRole('button',{name:'Sign in',exact:true}).click()]);
        return page;
    }
    const a=await login(alice,1366),b=await login(bob,390);
    await a.goto(base+'/post/create');await a.locator('#title').fill('Browser walkthrough');await a.locator('#content').fill('**Hello DevConnect**');
    await Promise.all([a.waitForURL('**/post/*'),a.getByRole('button',{name:'Publish post'}).click()]);
    assert.equal(await a.locator('.markdown-body strong').textContent(),'Hello DevConnect');
    const post=a.url();await b.goto(post);await b.locator('#comment').fill('Browser comment');await b.getByRole('button',{name:'Post comment'}).click();
    await b.getByText('Browser comment',{exact:true}).waitFor();
    await a.goto(base+'/developers/'+bob.id);await Promise.all([a.waitForURL('**/network'),a.getByRole('button',{name:'Connect',exact:true}).click()]);
    await b.goto(base+'/network');await Promise.all([b.waitForNavigation(),b.getByRole('button',{name:'Accept',exact:true}).click()]);
    const c=await Connection.findOne();assert.equal(c.status,'accepted');
    const conversation=base+'/network/'+c.id+'/messages';
    await Promise.all([a.goto(conversation),b.goto(conversation)]);
    await a.locator('#message').fill('Live message from Alice');await a.getByRole('button',{name:'Send',exact:true}).click();
    await b.getByText('Live message from Alice',{exact:true}).waitFor({timeout:20000});
    await a.goto(base+'/projects');
    await a.locator('.launch summary').click();await a.locator('input[name=title]').fill('Build the browser test');await a.locator('textarea[name=pitch]').fill('A team project');await a.locator('.launch input[name=skills]').fill('react');await a.locator('.launch button').click();
    await a.waitForURL('**/projects?view=mine');
    const project=await Project.findOne();
    await b.goto(base+'/projects');await b.locator('input[name=message]').fill('I can help');await b.getByRole('button',{name:'Request to join'}).click();await b.waitForURL('**/projects?view=mine');
    await a.reload();await a.getByRole('button',{name:'Accept',exact:true}).click();await a.waitForURL('**/projects?view=mine');
    await b.reload();await b.getByRole('link',{name:'Open workspace'}).click();await b.waitForURL('**/workspace');
    await b.getByText('Add task or milestone',{exact:true}).click();await b.locator('input[name=title]').fill('Ship MVP');await b.locator('select[name=kind]').selectOption('milestone');await b.getByRole('button',{name:'Create item'}).click();
    await b.getByText('Ship MVP',{exact:true}).waitFor();
    await b.locator('select[name=status]').selectOption('done');await b.getByRole('button',{name:'Move',exact:true}).click();await b.getByText('1 of 1 items complete').waitFor();
    assert.equal((await Project.findById(project._id)).tasks[0].status,'done');
    await b.locator('.mobile-nav summary').click();await b.locator('.mobile-nav-panel').getByRole('link',{name:'Network'}).waitFor();
    // Browser account forms must retain an authentic same-origin Origin while
    // preventing bearer-token links from leaking through Referer.
    a.setDefaultTimeout(10000);
    // The account regression does not require live event streams.
    await a.addInitScript(()=>{Object.defineProperty(window,'EventSource',{value:undefined});});
    const mail=require('../services/mailService'),sent=[];
    t.mock.method(mail,'configured',()=>true);
    t.mock.method(mail,'origin',()=>base);
    t.mock.method(mail,'deliver',async message=>sent.push(message));
    async function submitAccount(path,button){
        const responsePromise=a.waitForResponse(r=>r.url()===base+path&&r.request().method()==='POST',{timeout:10000});
        await a.getByRole('button',{name:button,exact:true}).click();
        const response=await responsePromise;
        assert.equal(response.status(),200);
        const headers=await response.request().allHeaders();
        assert.equal(headers.origin,base);
        assert.ok(!headers.referer||!headers.referer.includes('token='),'Bearer token must not be in Referer');
        return response;
    }
    const accountPage=await a.goto(base+'/account');
    assert.equal(accountPage.headers()['referrer-policy'],'strict-origin');
    assert.match(accountPage.headers()['cache-control'],/\bno-store\b/);
    await submitAccount('/account/verify/send','Send verification email');
    assert.equal(sent.length,1);
    const verifyLink=sent[0].text.match(/https?:\/\/\S+/)[0];
    await a.goto(verifyLink);
    assert.equal((await User.findById(alice.id)).emailVerifiedAt,null);
    await submitAccount('/account/verify','Verify my email');
    assert.ok((await User.findById(alice.id)).emailVerifiedAt);
    await a.goto(base+'/account/forgot');
    await a.getByLabel('Email',{exact:true}).fill(alice.email);
    await submitAccount('/account/forgot','Send reset link');
    assert.equal(sent.length,2);
    const resetLink=sent[1].text.match(/https?:\/\/\S+/)[0];
    await a.goto(resetLink);
    await a.getByLabel('New password',{exact:true}).fill('new-test-password123');
    await submitAccount('/account/reset','Reset password');
    await a.getByText('Password reset. Sign in using your new password.').waitFor();
    await a.goto(base+'/auth/login');await a.locator('#email').fill(alice.email);
    await a.locator('#password').fill('new-test-password123');
    await Promise.all([a.waitForURL('**/dashboard'),a.getByRole('button',{name:'Sign in',exact:true}).click()]);
    await a.context().close();await b.context().close();
});
