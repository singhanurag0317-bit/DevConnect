const Project=require('../models/Project');
const {validId}=require('./profileService');
const {InputError}=require('./pagination');
const STATUS=['todo','doing','done'];
const KINDS=['task','milestone'];
const MAX_TASKS=200;
const same=(a,b)=>String(a?._id||a)===String(b?._id||b);
const membership=user=>({$or:[{owner:user},{requests:{$elemMatch:{applicant:user,status:'accepted'}}}]});
const checkId=id=>{if(!validId(id))throw new InputError('Workspace not found.',404);return id};
function repositoryUrl(value) {
    if(typeof value!=='string'||value.length>300)throw new InputError('Enter a valid GitHub repository URL.');
    if(!value.trim())return '';
    let url;
    try{url=new URL(value.trim())}catch{throw new InputError('Enter a valid GitHub repository URL.')}
    if(url.protocol!=='https:'||url.hostname!=='github.com'||url.port||url.username||url.password||url.search||url.hash||
       !/^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url.pathname))throw new InputError('Use https://github.com/owner/repository.');
    return url.href.replace(/\/$/,'');
}
function dueDate(value) {
    if(value===undefined||value===''||value===null)return null;
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new InputError('Enter a valid due date.');
    const date=new Date(value+'T00:00:00.000Z');
    if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)throw new InputError('Enter a valid due date.');
    return date;
}
function taskInput(body) {
    const title=typeof body?.title==='string'?body.title.trim():'';
    const description=body?.description===undefined?'':body.description;
    const kind=body?.kind===undefined?'task':body.kind;
    if(!title||title.length>100||typeof description!=='string'||description.trim().length>500||!KINDS.includes(kind))
        throw new InputError('Use a title (1–100 characters), description (up to 500) and valid task type.');
    const assignee=body?.assignee===undefined||body.assignee===null||body.assignee===''?null:body.assignee;
    if(assignee!==null&&!validId(assignee))throw new InputError('Choose an approved team member.');
    return {title,description:description.trim(),kind,assignee,dueDate:dueDate(body?.dueDate)};
}
function taskStatus(value) {
    if(!STATUS.includes(value))throw new InputError('Select a valid status.');
    return value;
}
async function readWorkspace(id,user) {
    const project=await Project.findOne({_id:checkId(id),...membership(user)})
        .select('title pitch owner repositoryUrl tasks requests.applicant requests.status')
        .populate('owner tasks.assignee tasks.createdBy requests.applicant','name').lean();
    if(!project)throw new InputError('Workspace not found.',404);
    const members=[project.owner,...(project.requests||[]).filter(r=>r.status==='accepted').map(r=>r.applicant)].filter(Boolean);
    // Exclude pending and declined applicant data from the workspace response.
    return {id:project._id,title:project.title,pitch:project.pitch,repositoryUrl:project.repositoryUrl||'',
        tasks:project.tasks||[],members,own:same(project.owner,user)};
}
async function addTask(id,user,body) {
    const data=taskInput(body);
    const filter={_id:checkId(id),...membership(user),['tasks.'+(MAX_TASKS-1)]:{$exists:false}};
    if(data.assignee)filter.$and=[membership(data.assignee)];
    const result=await Project.updateOne(filter,{$push:{tasks:{...data,status:'todo',createdBy:user,createdAt:new Date()}}},{runValidators:true});
    if(!result.modifiedCount)throw new InputError('Workspace unavailable, assignee not on team, or task capacity reached.',409);
}
async function moveTask(id,taskId,user,status) {
    if(!validId(taskId))throw new InputError('Task not found.',404);
    const result=await Project.updateOne({_id:checkId(id),...membership(user),'tasks._id':taskId},
        {$set:{'tasks.$[item].status':taskStatus(status)}},{arrayFilters:[{'item._id':taskId}],runValidators:true});
    if(!result.matchedCount)throw new InputError('Task not found.',404);
}
async function assignTask(id,taskId,user,assignee) {
    if(!validId(taskId)||typeof assignee!=='string'||(assignee&&!validId(assignee)))throw new InputError('Invalid task or assignee.');
    const filter={_id:checkId(id),owner:user,'tasks._id':taskId};
    if(assignee)filter.$and=[membership(assignee)];
    const result=await Project.updateOne(filter,{$set:{'tasks.$[item].assignee':assignee||null}},{arrayFilters:[{'item._id':taskId}],runValidators:true});
    if(!result.matchedCount)throw new InputError('Task unavailable or assignee not on team.',409);
}
async function removeTask(id,taskId,user) {
    if(!validId(taskId))throw new InputError('Task not found.',404);
    const result=await Project.updateOne({_id:checkId(id),owner:user,'tasks._id':taskId},{$pull:{tasks:{_id:taskId}}});
    if(!result.modifiedCount)throw new InputError('Task not found or not yours.',404);
}
async function setRepository(id,user,value) {
    const result=await Project.updateOne({_id:checkId(id),owner:user},{$set:{repositoryUrl:repositoryUrl(value)}},{runValidators:true});
    if(!result.matchedCount)throw new InputError('Workspace not found.',404);
}
module.exports={STATUS,KINDS,MAX_TASKS,membership,taskInput,taskStatus,repositoryUrl,dueDate,readWorkspace,addTask,moveTask,assignTask,removeTask,setRepository};
