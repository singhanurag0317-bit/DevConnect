const router = require('express').Router();
const Project = require('../models/Project');
const clean = value => typeof value === 'string' ? value.trim() : '';
const tags = value => [...new Set(clean(value).toLowerCase().split(',').map(s => s.trim()).filter(Boolean))];
const validId = id => /^[0-9a-f]{24}$/i.test(id);

function rank(projects, skills) {
    return projects.map(project => {
        const matches = project.skills.filter(skill => skills.includes(skill));
        return { ...project, matches, score: matches.length / project.skills.length };
    }).sort((a, b) => b.score - a.score);
}

// Public demo uses only fixtures, never a user's projects or requests.
router.get('/demo', (req, res) => {
    const skills = tags(req.query.skills ?? 'React, Node.js');
    const examples = [
        ['Mira', 'Campus atlas', 'Map accessible routes between lecture halls. Build the route preview and keyboard controls.', ['react', 'css'], 2],
        ['Aarav', 'Pull request digest', 'Turn weekly code reviews into a team digest. Help connect the GitHub API to our dashboard.', ['react', 'node.js'], 1],
        ['Kim', 'Transit data lab', 'Compare scheduled and actual arrival times using local open data.', ['python', 'sql'], 3]
    ];
    const cards = rank(examples.map(([creator, title, pitch, stack, slots]) =>
        ({ creator, title, pitch, skills: stack, slots })), skills);
    res.render('pages/projects', { user: null, demo: true, cards, skills, mine: false });
});

router.use((req, res, next) => {
    if (!req.user) return res.redirect('/auth/login');
    if (req.method === 'POST' && req.get('sec-fetch-site') === 'cross-site') return res.sendStatus(403);
    next();
});

router.get('/', async (req, res) => {
    const skills = tags(req.query.skills);
    const mine = req.query.view === 'mine';
    const filter = mine ? { $or: [{ owner: req.user._id }, { 'requests.applicant': req.user._id }] } : {};
    const projects = await Project.find(filter).sort({ createdAt: -1, _id: -1 }).limit(100)
        .populate('owner requests.applicant', 'name').lean();
    const cards = rank(projects.map(project => {
        const owner = String(project.owner?._id) === String(req.user._id);
        const requests = project.requests.filter(r => owner || String(r.applicant?._id) === String(req.user._id));
        return { ...project, owner, requests, creator: project.owner?.name || 'Former member' };
    }), skills);
    res.render('pages/projects', { user: req.user, demo: false, cards, skills, mine });
});

router.post('/', async (req, res) => {
    const { title, pitch, skills, slots } = req.body || {};
    const stack = tags(skills);
    if (!clean(title) || clean(title).length > 80 || !clean(pitch) || clean(pitch).length > 400 ||
        !stack.length || stack.length > 8 || stack.some(s => s.length > 24) || !/^(?:[1-9]|10)$/.test(clean(slots)))
        return res.status(400).send('Check project details. Use 1–8 skills and 1–10 openings.');
    await Project.create({ owner: req.user._id, title: clean(title), pitch: clean(pitch), skills: stack, slots: Number(slots) });
    res.redirect(303, '/projects?view=mine');
});

router.post('/:id/join', async (req, res) => {
    const message = clean(req.body?.message);
    if (!validId(req.params.id) || !message || message.length > 200) return res.sendStatus(400);
    const applicant = req.user._id;
    const result = await Project.updateOne({
        _id: req.params.id, owner: { $ne: applicant }, slots: { $gt: 0 },
        'requests.applicant': { $ne: applicant }
    }, { $push: { requests: { applicant, message, status: 'pending' } } });
    if (!result.modifiedCount) return res.status(409).send('Already requested, unavailable or your own project.');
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
    }, { $set: { 'requests.$.status': decision }, ...(accepting && { $inc: { slots: -1 } }) });
    if (!result.modifiedCount) return res.status(409).send('Review unavailable. Refresh your projects.');
    res.redirect(303, '/projects?view=mine');
});

module.exports = router;
