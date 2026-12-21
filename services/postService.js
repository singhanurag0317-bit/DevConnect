const Post = require('../models/Post');
const { validId } = require('./profileService');
const { InputError, pageOptions, page } = require('./pagination');

function postInput(body, partial = false) {
    const update = {};
    for (const [field, max] of [['title', 160], ['content', 20000]]) {
        if (partial && body?.[field] === undefined) continue;
        const value = body?.[field];
        if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
            throw new InputError(`Enter a ${field} of 1–${max} characters.`);
        update[field] = value.trim();
    }
    if (!Object.keys(update).length) throw new InputError('No post fields provided.');
    return update;
}

function checkId(id) {
    if (!validId(id)) throw new InputError('Post not found.', 404);
    return id;
}
async function listPosts(query) {
    const { items, nextCursor } = await page(Post, {}, pageOptions(query),
        'title content author likes createdAt updatedAt', ['author', 'name']);
    return { posts: items, nextCursor };
}
async function createPost(body, author) {
    return Post.create({ ...postInput(body), author });
}
async function ownedPost(id, author) {
    const post = await Post.findById(checkId(id));
    if (!post) throw new InputError('Post not found.', 404);
    if (String(post.author) !== String(author)) throw new InputError('Not authorized.', 403);
    return post;
}
async function updatePost(id, author, body, partial = false) {
    const update = postInput(body, partial);
    await ownedPost(id, author);
    const post = await Post.findOneAndUpdate({ _id: id, author }, { $set: update }, { new: true, runValidators: true });
    if (!post) throw new InputError('Post not found.', 404);
    return post;
}
async function deletePost(id, author) {
    await ownedPost(id, author);
    await Post.deleteOne({ _id: id, author });
}
async function setLike(id, author, liked) {
    checkId(id);
    if (typeof liked !== 'boolean') throw new InputError('Choose like or unlike.');
    const result = await Post.updateOne({ _id: id }, liked ? { $addToSet: { likes: author } } : { $pull: { likes: author } });
    if (!result.matchedCount) throw new InputError('Post not found.', 404);
}
function commentInput(body) {
    if (typeof body?.content !== 'string' || !body.content.trim() || body.content.trim().length > 1000)
        throw new InputError('Enter a comment of 1–1000 characters.');
    return body.content.trim();
}
async function addComment(id, author, body) {
    const content = commentInput(body);
    // Bounded embedded comments: cap the 201st concurrent insert atomically.
    const result = await Post.updateOne({ _id: checkId(id), 'comments.199': { $exists: false } },
        { $push: { comments: { author, content, createdAt: new Date() } } }, { runValidators: true });
    if (!result.modifiedCount) throw new InputError('Post unavailable or comment limit reached.', 409);
}
async function deleteComment(id, commentId, author) {
    checkId(id);
    if (!validId(commentId)) throw new InputError('Comment not found.', 404);
    const result = await Post.updateOne({ _id: id, comments: { $elemMatch: { _id: commentId, author } } },
        { $pull: { comments: { _id: commentId, author } } });
    if (!result.modifiedCount) throw new InputError('Comment not found or not yours.', 404);
}
module.exports = { postInput, checkId, listPosts, createPost, ownedPost, updatePost, deletePost, setLike, commentInput, addComment, deleteComment };
