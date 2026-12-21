// No raw HTML, remote image loads or unsafe links in user-authored Markdown.
const md = require('markdown-it')({ html: false, linkify: false, breaks: true });
md.disable('image');
module.exports = content => md.render(content);
