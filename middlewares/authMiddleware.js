const jwt = require('jsonwebtoken');
const User = require('../models/User');

async function resolveUser(req) {
    const token = req.cookies?.token;
    if (typeof token !== 'string') return null;
    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
        return null;
    }
    if (typeof decoded?.id !== 'string' || !/^[a-f0-9]{24}$/i.test(decoded.id)) return null;
    return User.findById(decoded.id).select('-password');
}

const protect = async (req, res, next) => {
    req.user = await resolveUser(req);
    if (req.user) res.set('Cache-Control','private, no-store');
    if (!req.user) return res.status(401).json({ message: 'Not authorized' });
    next();
};

const getCurrentUser = async (req, res, next) => {
    req.user = await resolveUser(req);
    if (req.user) res.set('Cache-Control','private, no-store');
    next();
};

module.exports = protect;
module.exports.getCurrentUser = getCurrentUser;
