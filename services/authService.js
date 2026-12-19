const User = require('../models/User');
const generateToken = require('../utils/generateToken');

class AuthError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function credentials(body, registering = false) {
    const { name, email, password } = body || {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
        typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > (registering ? 72 : 1024)) {
        throw new AuthError(400, 'Enter a valid email and password.');
    }
    const normalizedName = typeof name === 'string' ? name.trim() : '';
    if (registering && (!normalizedName || normalizedName.length > 80 || password.length < 8)) {
        throw new AuthError(400, 'Enter a name (up to 80 characters) and a password of at least 8 characters.');
    }
    return { name: normalizedName, email: normalizedEmail, password };
}

async function register(body) {
    const { name, email, password } = credentials(body, true);
    try {
        // The database's unique email index is the authoritative concurrency guard.
        return await User.create({ name, email, password });
    } catch (err) {
        if (err.code === 11000) throw new AuthError(409, 'Email already registered.');
        throw err;
    }
}

async function login(body) {
    const { email, password } = credentials(body);
    const user = await User.findOne({ email });
    if (!user || !(await user.comparePassword(password))) {
        throw new AuthError(401, 'Invalid email or password.');
    }
    return user;
}

function cookieOptions() {
    return { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' };
}

function setSession(res, user) {
    res.cookie('token', generateToken(user._id), { ...cookieOptions(), maxAge: 7 * 24 * 60 * 60 * 1000 });
}

function clearSession(res) {
    res.clearCookie('token', cookieOptions());
}

function selfView(user) {
    return { id: user._id, name: user.name, email: user.email };
}

module.exports = { AuthError, credentials, register, login, setSession, clearSession, selfView };
