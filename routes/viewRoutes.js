const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Post = require('../models/Post');
const auth = require('../services/authService');
const { getCurrentUser } = require('../middlewares/authMiddleware');

// LANDING PAGE — show to non-authenticated users, redirect authenticated ones to dashboard
router.get('/', getCurrentUser, async (req, res) => {
    if (req.user) return res.redirect('/dashboard');
    // Gather platform stats for the landing page
    let stats = { users: 0, posts: 0, likes: 0 };
    try {
        stats.users = await User.countDocuments();
        stats.posts = await Post.countDocuments();
        // Sum all likes across posts
        const likesAgg = await Post.aggregate([
            { $project: { likeCount: { $size: { $ifNull: ['$likes', []] } } } },
            { $group: { _id: null, total: { $sum: '$likeCount' } } }
        ]);
        stats.likes = likesAgg.length ? likesAgg[0].total : 0;
    } catch (e) {
        // If DB isn't connected yet, defaults stay at 0
    }
    res.render('pages/landing', { stats });
});

// AUTH PAGES
router.get('/auth/login', (req, res) => {
    res.render('pages/login', { error: null });
});

router.post('/auth/login', async (req, res, next) => {
    try {
        const user = await auth.login(req.body);
        auth.setSession(res, user);
        res.redirect('/dashboard');
    } catch (err) {
        if (err instanceof auth.AuthError) return res.status(err.status).render('pages/login', { error: err.message });
        next(err);
    }
});

router.get('/auth/register', (req, res) => {
    res.render('pages/register', { error: null });
});

router.post('/auth/register', async (req, res, next) => {
    try {
        await auth.register(req.body);
        res.redirect('/auth/login');
    } catch (err) {
        if (err instanceof auth.AuthError) return res.status(err.status).render('pages/register', { error: err.message });
        next(err);
    }
});

router.post('/auth/logout', (req, res) => {
    auth.clearSession(res);
    res.redirect(303, '/auth/login');
});

router.use('/developers', getCurrentUser, require('./profileRoutes'));

router.use('/projects', getCurrentUser, require('./projects'));

// DASHBOARD
router.get('/dashboard', getCurrentUser, async (req, res) => {
    if (!req.user) return res.redirect('/auth/login');
    const posts = await Post.find().populate('author', 'name').sort({ createdAt: -1 });
    const totalUsers = await User.countDocuments();
    const userPostCount = await Post.countDocuments({ author: req.user._id });
    res.render('pages/dashboard', { user: req.user, posts, totalUsers, userPostCount });
});

// EXPLORE — public feed, requires login
router.get('/explore', getCurrentUser, async (req, res) => {
    if (!req.user) return res.redirect('/auth/login');
    const posts = await Post.find().populate('author', 'name').sort({ createdAt: -1 });
    const totalUsers = await User.countDocuments();
    res.render('pages/explore', { user: req.user, posts, totalUsers });
});

// CREATE POST
router.get('/post/create', getCurrentUser, (req, res) => {
    if (!req.user) return res.redirect('/auth/login');
    res.render('pages/createPost', { error: null, user: req.user });
});

router.post('/post/create', getCurrentUser, async (req, res) => {
    if (!req.user) return res.redirect('/auth/login');
    try {
        const { title, content } = req.body;
        await Post.create({ title, content, author: req.user._id });
        res.redirect('/dashboard');
    } catch (err) {
        res.render('pages/createPost', { error: 'Unable to publish the post. Check the title and content.', user: req.user });
    }
});

// LIKE / UNLIKE POST (AJAX or form)
router.post('/post/:id/like', getCurrentUser, async (req, res) => {
    if (!req.user) return res.redirect('/auth/login');
    try {
        const post = await Post.findById(req.params.id);
        if (!post) return res.redirect('/dashboard');
        const idx = post.likes.indexOf(req.user._id);
        if (idx === -1) {
            post.likes.push(req.user._id);
        } else {
            post.likes.splice(idx, 1);
        }
        await post.save();
        res.redirect('back');
    } catch (err) {
        res.redirect('/dashboard');
    }
});

// SINGLE POST
router.get('/post/:id', getCurrentUser, async (req, res) => {
    try {
        const post = await Post.findById(req.params.id).populate('author', 'name _id bio profileVisibility');
        if (!post) return res.redirect('/dashboard');
        // Get more posts by same author (for "More from author")
        const morePosts = await Post.find({ author: post.author._id, _id: { $ne: post._id } })
            .sort({ createdAt: -1 }).limit(3).select('title createdAt');
        res.render('pages/post', { post, user: req.user || null, morePosts });
    } catch (err) {
        res.redirect('/dashboard');
    }
});

// DELETE POST
router.post('/post/:id/delete', getCurrentUser, async (req, res) => {
    if (!req.user) return res.redirect('/auth/login');
    const post = await Post.findById(req.params.id);
    if (post && post.author.toString() === req.user._id.toString()) {
        await post.deleteOne();
    }
    res.redirect('/dashboard');
});

module.exports = router;