const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Post = require('../models/Post');
const auth = require('../services/authService');
const postsService = require('../services/postService');
const { InputError } = require('../services/pagination');
const markdown = require('../services/markdownService');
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
        await auth.setSession(res, user);
        res.redirect(process.env.REQUIRE_EMAIL_VERIFICATION==='true'&&!user.emailVerifiedAt?'/account':'/dashboard');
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

router.post('/auth/logout', async (req, res) => {
    await auth.clearSession(req,res);
    res.redirect(303, '/auth/login');
});

router.use('/developers', getCurrentUser, require('./profileRoutes'));

router.use('/projects', getCurrentUser, require('./projects'));

// DASHBOARD
router.get('/dashboard', getCurrentUser, async (req, res) => {
    if (!req.user) return res.redirect('/auth/login');
    const { posts, nextCursor } = await postsService.listPosts(req.query);
    const totalUsers = await User.countDocuments();
    const userPostCount = await Post.countDocuments({ author: req.user._id });
    res.render('pages/dashboard', { user: req.user, posts, nextCursor, totalUsers, userPostCount });
});

// EXPLORE — public feed, requires login
router.get('/explore', getCurrentUser, async (req, res) => {
    if (!req.user) return res.redirect('/auth/login');
    const { posts, nextCursor } = await postsService.listPosts(req.query);
    const totalUsers = await User.countDocuments();
    res.render('pages/explore', { user: req.user, posts, nextCursor, totalUsers });
});

// Editor and detail routes share the same input validation and ownership checks as the API.
const requireLogin = (req,res,next) => req.user ? next() : res.redirect('/auth/login');
const editor = (res,req,post,error = null,status = 200) => res.status(status).render('pages/createPost', {user:req.user,post,error});
router.get('/post/create', getCurrentUser, requireLogin, (req,res) => editor(res,req,null));
router.post('/post/create', getCurrentUser, requireLogin, async (req,res) => {
    try {
        const post = await postsService.createPost(req.body,req.user._id);
        res.redirect(303,'/post/'+post._id);
    } catch (err) {
        if (!(err instanceof InputError)) throw err;
        editor(res,req,{title:typeof req.body?.title==='string'?req.body.title:'',content:typeof req.body?.content==='string'?req.body.content:''},err.message,err.status);
    }
});
router.get('/post/:id/edit',getCurrentUser,requireLogin,async (req,res) => {
    editor(res,req,await postsService.ownedPost(req.params.id,req.user._id));
});
router.post('/post/:id/edit',getCurrentUser,requireLogin,async (req,res) => {
    try {
        await postsService.updatePost(req.params.id,req.user._id,req.body);
        res.redirect(303,'/post/'+req.params.id);
    } catch (err) {
        if (!(err instanceof InputError) || err.status!==400) throw err;
        const old = await postsService.ownedPost(req.params.id,req.user._id);
        editor(res,req,{_id:old._id,title:typeof req.body?.title==='string'?req.body.title:'',content:typeof req.body?.content==='string'?req.body.content:''},err.message,400);
    }
});
router.post('/post/:id/like',getCurrentUser,requireLogin,async (req,res) => {
    if (!['true','false'].includes(req.body?.liked)) throw new InputError('Choose like or unlike.');
    await postsService.setLike(req.params.id,req.user._id,req.body.liked==='true');
    res.redirect(303,'/post/'+req.params.id);
});
router.get('/post/:id',getCurrentUser,async (req,res) => {
    const post = await Post.findById(postsService.checkId(req.params.id))
        .populate('author','name _id bio profileVisibility').populate('comments.author','name');
    if (!post) return res.sendStatus(404);
    const morePosts = post.author ? await Post.find({ author:post.author._id,_id:{$ne:post._id} })
        .sort({_id:-1}).limit(3).select('title createdAt') : [];
    res.render('pages/post',{post,user:req.user||null,morePosts,renderedContent:markdown(post.content)});
});
router.post('/post/:id/comments',getCurrentUser,requireLogin,async (req,res) => {
    await postsService.addComment(req.params.id,req.user._id,req.body);
    res.redirect(303,'/post/'+req.params.id+'#discussion');
});
router.post('/post/:id/comments/:commentId/delete',getCurrentUser,requireLogin,async (req,res) => {
    await postsService.deleteComment(req.params.id,req.params.commentId,req.user._id);
    res.redirect(303,'/post/'+req.params.id+'#discussion');
});
router.post('/post/:id/delete',getCurrentUser,requireLogin,async (req,res) => {
    await postsService.deletePost(req.params.id,req.user._id);
    res.redirect(303,'/dashboard');
});

module.exports = router;
