const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const express=require('express');
const {chromium}=require('playwright');
const {AxeBuilder}=require('@axe-core/playwright');
const markdown=require('../services/markdownService');
const {rankProjects,ROLES}=require('../services/matchingService');
const {otherPerson}=require('../services/networkService');

test('synthetic browser layouts at phone and desktop widths, including editor interaction', {timeout:120000},async t=>{
    const id='1234567890abcdef12345678',peerId='1234567890abcdef12345679';
    const user={_id:id,name:'Alex Developer',email:'synthetic@example.test',skills:['react','node.js'],weeklyHours:8,headline:'Full-stack developer',bio:'I build applications.',preferredRole:'Full stack'};
    const peer={_id:peerId,name:'Jordan Engineer',headline:'Frontend engineer',skills:['react','css']};
    const post={_id:id,title:'Build a reliable API',content:'**A technical note** about development.',author:user,likes:[peerId],createdAt:new Date(),comments:[{_id:peerId,author:peer,content:'Useful example.',createdAt:new Date()}]};
    const connection={_id:peerId,requester:user,recipient:peer,status:'accepted'};
    const developer={skills:['react'],role:'Frontend',weeklyHours:6};
    const board={id,own:true,title:'Developer tools',pitch:'Build a small community tool.',repositoryUrl:'https://github.com/example/project',members:[user,peer],tasks:[{_id:id,title:'Design integration',kind:'milestone',status:'todo',assignee:user,description:'Test and document',dueDate:new Date()}]};
    const fixture=express();fixture.set('view engine','ejs');fixture.set('views','./views');fixture.use(express.static('public'));
    const checks=[
        ['landing',{stats:{users:2,posts:1,likes:0}}],
        ['login',{error:null}],['register',{error:null}],
        ['dashboard',{user,posts:[post],totalUsers:2,userPostCount:1,nextCursor:null}],
        ['explore',{user,posts:[post],totalUsers:2,nextCursor:null}],
        ['createPost',{user,post:null,error:null}],['post',{user,post,morePosts:[],renderedContent:markdown(post.content)}],
        ['developers',{user,developers:[user,peer],search:{q:'',skill:'',role:''},roles:ROLES,nextHref:null}],
        ['profile',{user,profile:user,own:true,connection:null}],['profileEdit',{user,profile:user,roles:ROLES,error:null}],
        ['projects',{user,demo:false,mine:false,developer,roles:ROLES,cards:rankProjects([{_id:id,title:'Developer tools',pitch:'Build a tool',skills:['react'],slots:2,creator:'Alex',owner:true,requests:[]}],developer),q:'',open:''}],
        ['network',{user,connections:[connection],nextCursor:null,summary:{unreadMessages:1,pendingConnections:0,projectNotices:1},otherPerson}],
        ['messages',{user,peer,connection,messages:[{_id:id,sender:peerId,recipient:id,text:'Can you review my PR?',createdAt:new Date()}],nextCursor:null,history:true}],
        ['workspace',{user,board}],['account',{user,mailConfigured:false,notice:null}],['accountAction',{mode:'forgot',notice:null,token:''}]
    ];
    for(const [name,data] of checks)fixture.get('/'+name,(req,res)=>res.render('pages/'+name,data));
    fixture.get('/api/network/summary',(req,res)=>res.json({unreadMessages:1,pendingConnections:0,projectNotices:1}));
    const server=fixture.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));
    const base='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH&&{executablePath:process.env.CHROMIUM_PATH}),args:['--no-sandbox']});
    t.after(()=>browser.close());
    const context=await browser.newContext({viewport:{width:390,height:844}});const page=await context.newPage();
    await page.addInitScript(()=>{Object.defineProperty(window,'EventSource',{value:undefined})});
    await page.route(/https:\/\/fonts\./,route=>route.abort());
    const problems=[];
    for(const width of [390,1366]){
        await page.setViewportSize({width,height:900});
        for(const [name] of checks){
            const res=await page.goto(base+'/'+name,{waitUntil:'domcontentloaded'});
            assert.equal(res.status(),200,name);
            const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);
            if(overflow)problems.push(name+' overflows at '+width);
            if(width===1366){
                const report=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
                for(const v of report.violations.filter(v=>['serious','critical'].includes(v.impact)))problems.push(name+' '+v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));
            }
        }
    }
    await page.goto(base+'/createPost');await page.locator('#content').fill('Example');
    await page.locator('#content').evaluate(el=>el.setSelectionRange(0,7));await page.getByRole('button',{name:'Bold'}).click();assert.equal(await page.locator('#content').inputValue(),'**Example**');
    await page.goto(base+'/workspace');await page.getByRole('button',{name:'Dark mode',exact:true}).click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    await page.goto(base+'/network');assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    for(const [name] of checks){
        await page.goto(base+'/'+name);
        assert.equal(await page.locator('html').getAttribute('data-theme'),'dark',name);
        const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);
        if(overflow)problems.push(name+' dark overflows');
        const report=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
        for(const v of report.violations.filter(v=>['serious','critical'].includes(v.impact)))problems.push(name+' dark '+v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));
    }
    assert.deepEqual(problems,[]);
});
