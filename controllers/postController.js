const Post = require('../models/Post');
const posts = require('../services/postService');
exports.createPost = async (req, res) => res.status(201).json({ message: 'Post created', post: await posts.createPost(req.body, req.user._id) });
exports.getAllPosts = async (req, res) => res.json(await posts.listPosts(req.query));
exports.getPost = async (req, res) => {
    const post = await Post.findById(posts.checkId(req.params.id)).populate('author comments.author', 'name');
    if (!post) return res.status(404).json({ message: 'Post not found' });
    res.json({ post });
};
exports.updatePost = async (req, res) => res.json({ message: 'Post updated', post: await posts.updatePost(req.params.id, req.user._id, req.body, true) });
exports.deletePost = async (req, res) => {
    await posts.deletePost(req.params.id, req.user._id);
    res.json({ message: 'Post deleted' });
};
exports.setLike = async (req, res) => {
    await posts.setLike(req.params.id, req.user._id, req.body?.liked);
    res.sendStatus(204);
};
exports.addComment = async (req, res) => {
    await posts.addComment(req.params.id, req.user._id, req.body);
    res.sendStatus(201);
};
exports.deleteComment = async (req, res) => {
    await posts.deleteComment(req.params.id, req.params.commentId, req.user._id);
    res.sendStatus(204);
};
