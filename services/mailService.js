const nodemailer=require('nodemailer');
function provider(env=process.env){
    if(env.RESEND_API_KEY&&env.MAIL_FROM)return 'resend';
    if(env.BREVO_API_KEY&&typeof env.BREVO_SENDER_EMAIL==='string'&&
        /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(env.BREVO_SENDER_EMAIL))return 'brevo';
    if(env.MAIL_FROM&&env.SMTP_HOST&&env.SMTP_USER&&env.SMTP_PASS&&
        ['465','587'].includes(env.SMTP_PORT||'587'))return 'smtp';
    return null;
}
function configured(env=process.env){return provider(env)!==null;}
function origin(){
    const value=process.env.APP_ORIGIN|| (process.env.RENDER==='true'?process.env.RENDER_EXTERNAL_URL:null)||'http://localhost:'+(process.env.PORT||5000);
    const url=new URL(value);
    if(url.origin!==value||!['http:','https:'].includes(url.protocol)||
       (process.env.NODE_ENV==='production'&&url.protocol!=='https:'))throw Error('Invalid APP_ORIGIN.');
    return url.origin;
}
async function deliver({to,subject,text}){
    const selected=provider();
    if(!selected)throw Error('Mail sender not configured.');
    if(selected==='resend'){
        const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{
            Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'
        },body:JSON.stringify({from:process.env.MAIL_FROM,to:[to],subject,text}),signal:AbortSignal.timeout(15000)});
        if(!response.ok)throw Error('Email provider rejected the message.');
        return;
    }
    if(selected==='brevo'){
        // Use plaintext transactional emails, not campaigns or HTML templates.
        const response=await fetch('https://api.brevo.com/v3/smtp/email',{
            method:'POST',headers:{'api-key':process.env.BREVO_API_KEY,'Content-Type':'application/json'},
            body:JSON.stringify({
                sender:{name:process.env.BREVO_SENDER_NAME||'DevConnect',email:process.env.BREVO_SENDER_EMAIL},
                to:[{email:to}],subject,textContent:text
            }),signal:AbortSignal.timeout(15000)
        });
        if(!response.ok)throw Error('Email provider rejected the message.');
        return;
    }
    const port=Number(process.env.SMTP_PORT||587);
    const client=nodemailer.createTransport({host:process.env.SMTP_HOST,port,secure:port===465,requireTLS:true,
        auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000});
    await client.sendMail({from:process.env.MAIL_FROM,to,subject,text,disableFileAccess:true,disableUrlAccess:true});
}
module.exports={configured,origin,deliver};
