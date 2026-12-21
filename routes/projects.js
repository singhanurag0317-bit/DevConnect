const router = require('express').Router();
const Project = require('../models/Project');
const clean = value => typeof value === 'string' ? value.trim() : '';
const { ROLES, normalizeSkills: tags, rankProjects } = require('../services/matchingService');
const { validId } = require('../services/profileService');
const {live}=require('../services/liveEvents');
const workspace=require('../services/workspaceService');
const {InputError}=require('../services/pagination');

function preferences(query, fallback = '', saved = {}) {
    const rawSkills = query.skills ?? fallback;
    const role = query.role ?? saved.preferredRole ?? '';
    const hours = query.hours ?? (saved.weeklyHours == null ? '' : String(saved.weeklyHours));
    if (typeof rawSkills !== 'string' || rawSkills.length > 2048 ||
        typeof role !== 'string' || (role && !ROLES.includes(role)) ||
        typeof hours !== 'string' || (hours && !/^(?:[0-9]|[1-3][0-9]|40)$/.test(hours))) return null;
    const skills = tags(rawSkills);
    if (skills.length > 50 || skills.some(s => s.length > 24)) return null;
    return { skills, role, weeklyHours: hours === '' ? null : Number(hours) };
}

// Public demo uses only fixtures, never a user's projects or requests.
router.get('/demo', (req, res) => {
    const developer = preferences(req.query, 'React, Node.js');
    if (!developer) return res.status(400).send('Check your matching preferences.');
    const examples = [
        ['Mira', 'Campus atlas', 'Map accessible routes between lecture halls. Build the route preview and keyboard controls.', ['react', 'css'], 2, 'Frontend', 4],
        ['Aarav', 'Pull request digest', 'Turn weekly code reviews into a team digest. Help connect the GitHub API to our dashboard.', ['react', 'node.js'], 1, 'Full stack', 6],
        ['Kim', 'Transit data lab', 'Compare scheduled and actual arrival times using local open data.', ['python', 'sql'], 3, 'Data / ML', 3]
    ];
    const cards = rankProjects(examples.map(([creator, title, pitch, stack, slots, requiredRole, weeklyHours]) =>
        ({ creator, title, pitch, skills: stack, slots, requiredRole, weeklyHours })), developer);
    res.render('pages/projects', { user: null, demo: true, cards, developer, roles: ROLES, mine: false });
});

router.use((req, res, next) => {
    if (!req.user) return res.redirect('/auth/login');
    if (req.method === 'POST' && req.get('sec-fetch-site') === 'cross-site') return res.sendStatus(403);
    next();
});

router.get('/', async (req, res) => {
    const developer = preferences(req.query, (req.user.skills || []).join(', '), req.user);
    if (!developer) return res.status(400).send('Check your matching preferences.');
    const mine = req.query.view === 'mine';
    const filter = mine ? { $or: [{ owner: req.user._id }, { 'requests.applicant': req.user._id }] } : {};
    const q=req.query.q??'', open=req.query.open??'';
    if(typeof q!=='string'||q.length>80||!['','1'].includes(open))throw new InputError('Invalid project search.');
    if(q.trim()){
        const literal=new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i');
        filter.$and=[{$or:[{title:literal},{pitch:literal}]}];
    }
    if(open==='1'){filter.slots={$gt:0};filter.recruitingOpen={$ne:false};}
    const projects = await Project.find(filter).select('-tasks -repositoryUrl').sort({ createdAt: -1, _id: -1 }).limit(100)
        .populate('owner requests.applicant', 'name').lean();
    const cards = rankProjects(projects.map(project => {
        const owner = String(project.owner?._id) === String(req.user._id);
        const requests = project.requests.filter(r => owner || String(r.applicant?._id) === String(req.user._id));
        return { ...project, owner, requests, creator: project.owner?.name || 'Former member' };
    }), developer);
    res.render('pages/projects', { user: req.user, demo: false, cards, developer, roles: ROLES, mine, q, open });
});

router.post('/', async (req, res) => {
    const { title, pitch, skills, slots, requiredRole = '', weeklyHours = '' } = req.body || {};
    const stack = typeof skills === 'string' ? tags(skills) : [];
    if (!clean(title) || clean(title).length > 80 || !clean(pitch) || clean(pitch).length > 400 ||
        !stack.length || stack.length > 8 || stack.some(s => s.length > 24) || !/^(?:[1-9]|10)$/.test(clean(slots)) ||
        (requiredRole !== '' && !ROLES.includes(requiredRole)) ||
        (weeklyHours !== '' && (typeof weeklyHours !== 'string' || !/^(?:[1-9]|[1-3][0-9]|40)$/.test(weeklyHours))))
        return res.status(400).send('Check project details. Use 1–8 skills and 1–10 openings.');
    await Project.create({ owner: req.user._id, title: clean(title), pitch: clean(pitch), skills: stack, slots: Number(slots),
        ...(requiredRole && { requiredRole }), ...(weeklyHours && { weeklyHours: Number(weeklyHours) }) });
    res.redirect(303, '/projects?view=mine');
});

router.post('/:id/join', async (req, res) => {
    const message = clean(req.body?.message);
    if (!validId(req.params.id) || !message || message.length > 200) return res.sendStatus(400);
    const applicant = req.user._id;
    const result = await Project.updateOne({
        _id: req.params.id, owner: { $ne: applicant }, slots: { $gt: 0 }, recruitingOpen:{$ne:false}, 'requests.199':{$exists:false},
        'requests.applicant': { $ne: applicant }
    }, { $push: { requests: { applicant, message, status: 'pending' } } });
    if (!result.modifiedCount) return res.status(409).send('Already requested, unavailable or your own project.');
    const project=await Project.findById(req.params.id).select('owner');
    if(project)live.publish(project.owner,applicant);
    res.redirect(303, '/projects?view=mine');
});

router.post('/:id/review/:request', async (req, res) => {
    const { id, request } = req.params;
    const decision = req.body?.decision;
    if (!validId(id) || !validId(request) || !['accepted', 'declined'].includes(decision)) return res.sendStatus(400);
    const accepting = decision === 'accepted';
    // Match the request and reserve a seat in one conditional document write.
    const result = await Project.updateOne({
        _id: id, owner: req.user._id, ...(accepting && { slots: { $gt: 0 } }),
        requests: { $elemMatch: { _id: request, status: 'pending' } }
    }, { $set: { 'requests.$.status': decision, 'requests.$.reviewedAt':new Date(), 'requests.$.seenAt':null }, ...(accepting && { $inc: { slots: -1 } }) });
    if (!result.modifiedCount) return res.status(409).send('Review unavailable. Refresh your projects.');
    const project=await Project.findById(id).select('requests');
    const reviewed=project?.requests.id(request);if(reviewed)live.publish(req.user._id,reviewed.applicant);
    res.redirect(303, '/projects?view=mine');
});

router.post('/:id/withdraw',async(req,res)=>{
    if(!validId(req.params.id))return res.sendStatus(404);
    const result=await Project.updateOne({_id:req.params.id,requests:{$elemMatch:{applicant:req.user._id,status:'pending'}}},
        {$pull:{requests:{applicant:req.user._id,status:'pending'}}});
    if(!result.modifiedCount)throw new InputError('Pending request not found.',404);
    const project=await Project.findById(req.params.id).select('owner');
    if(project)live.publish(project.owner,req.user._id);
    res.redirect(303,'/projects?view=mine');
});
router.post('/:id/recruitment',async(req,res)=>{
    if(!validId(req.params.id)||!['true','false'].includes(req.body?.open))throw new InputError('Invalid recruitment state.');
    const result=await Project.updateOne({_id:req.params.id,owner:req.user._id},{$set:{recruitingOpen:req.body.open==='true'}});
    if(!result.matchedCount)throw new InputError('Project not found.',404);
    res.redirect(303,'/projects?view=mine');
});
router.post('/:id/seen',async(req,res)=>{
    if(!validId(req.params.id))return res.sendStatus(404);
    await Project.updateOne({_id:req.params.id,requests:{$elemMatch:{applicant:req.user._id,status:{$in:['accepted','declined']},reviewedAt:{$exists:true},seenAt:null}}},
        {$set:{'requests.$.seenAt':new Date()}});
    live.publish(req.user._id);
    res.redirect(303,'/projects?view=mine');
});
router.get('/:id/workspace',async(req,res)=>{
    const board=await workspace.readWorkspace(req.params.id,req.user._id);
    res.render('pages/workspace',{user:req.user,board});
});
const back=(req,res)=>res.redirect(303,'/projects/'+req.params.id+'/workspace');
router.post('/:id/workspace/tasks',async(req,res)=>{await workspace.addTask(req.params.id,req.user._id,req.body);back(req,res)});
router.post('/:id/workspace/tasks/:task/status',async(req,res)=>{await workspace.moveTask(req.params.id,req.params.task,req.user._id,req.body?.status);back(req,res)});
router.post('/:id/workspace/tasks/:task/assign',async(req,res)=>{await workspace.assignTask(req.params.id,req.params.task,req.user._id,req.body?.assignee);back(req,res)});
router.post('/:id/workspace/tasks/:task/delete',async(req,res)=>{await workspace.removeTask(req.params.id,req.params.task,req.user._id);back(req,res)});
router.post('/:id/workspace/repository',async(req,res)=>{await workspace.setRepository(req.params.id,req.user._id,req.body?.url);back(req,res)});
module.exports = router;
