(() => {
    const conversation = document.querySelector('[data-conversation]');
    const history = conversation?.dataset.history === 'true';
    const list = conversation?.querySelector('[data-message-list]');
    const status = conversation?.querySelector('[data-message-status]');
    const form = conversation?.querySelector('[data-message-form]');
    const endpoint = conversation ? '/api/network/' + conversation.dataset.conversation : null;
    let running = false, recheck = false, lastRead = null, signature = null;
    async function updateSummary() {
        const response=await fetch('/api/network/summary',{cache:'no-store'});
        if(!response.ok)return;
        const {pendingConnections,unreadMessages,projectNotices=0}=await response.json();
        const total=pendingConnections+unreadMessages+projectNotices;
        document.querySelectorAll('[data-network-badge]').forEach(el=>{el.textContent=total>99?'99+':String(total);el.hidden=!total});
        document.querySelectorAll('[data-pending-count]').forEach(el=>el.textContent=pendingConnections);
        document.querySelectorAll('[data-unread-count]').forEach(el=>el.textContent=unreadMessages);
        document.querySelectorAll('[data-project-count]').forEach(el=>el.textContent=projectNotices);
    }
    async function updateMessages(){
        if(!endpoint||history)return;
        const response=await fetch(endpoint+'/messages',{cache:'no-store'});
        if(!response.ok){
            if(response.status===404||response.status===401){status.textContent='Conversation no longer available.';form.querySelector('button').disabled=true;}
            return;
        }
        const {messages,nextCursor}=await response.json();
        let old=conversation.querySelector('.older-messages');
        if(nextCursor&&!old){old=document.createElement('a');old.className='older-messages';old.textContent='← Older messages';conversation.prepend(old);}
        if(old){old.hidden=!nextCursor;if(nextCursor)old.href=location.pathname+'?before='+encodeURIComponent(nextCursor);}
        const nextSignature=JSON.stringify(messages.map(m=>[m._id,m.readAt]));
        if(signature!==nextSignature){
            const atBottom=list.scrollHeight-list.scrollTop-list.clientHeight<80||signature===null;
            list.replaceChildren();
            if(!messages.length){const p=document.createElement('p');p.textContent='No messages yet. Say hello!';list.append(p);}
            for(const m of messages){
                const item=document.createElement('article'),own=m.sender===conversation.dataset.user;
                item.className='message'+(own?' own':'');
                const p=document.createElement('p');p.textContent=m.text;
                const time=document.createElement('small');time.textContent=new Date(m.createdAt).toLocaleString()+(own&&m.readAt?' · Read':'');
                item.append(p,time);list.append(item);
            }
            if(atBottom)list.scrollTop=list.scrollHeight;
            signature=nextSignature;
        }
        const latest=messages.at(-1)?._id;
        if(latest&&latest!==lastRead&&messages.some(m=>m.recipient===conversation.dataset.user&&!m.readAt)&&!document.hidden){
            const read=await fetch(endpoint+'/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({through:latest})});
            if(read.ok)lastRead=latest;
        }
    }
    async function refresh(){
        if(running){recheck=true;return;}
        running=true;
        try{await updateMessages();await updateSummary();}catch{/* reconnect or periodic refresh */}finally{
            running=false;if(recheck){recheck=false;refresh();}
        }
    }
    if(form)form.addEventListener('submit',async event=>{
        event.preventDefault();const button=form.querySelector('button'),field=form.elements.text;
        button.disabled=true;status.textContent='Sending…';
        try{
            const result=await fetch(endpoint+'/messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:field.value})});
            if(!result.ok)throw Error('Message not sent. Check the connection and retry.');
            field.value='';status.textContent='Sent';await refresh();
        }catch(error){status.textContent=error.message||'Message not sent.';}finally{button.disabled=false;}
    });
    if('EventSource' in window){const stream=new EventSource('/api/network/events');stream.addEventListener('refresh',refresh);window.addEventListener('pagehide',()=>stream.close(),{once:true});}
    // Reconcile missed events and support cross-instance requests even without a shared bus.
    setInterval(()=>{if(!document.hidden)refresh()},15000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
    refresh();
})();
