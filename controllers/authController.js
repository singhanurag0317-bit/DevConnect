const auth = require('../services/authService');

const handle = (fn) => async (req, res, next) => {
    try {
        await fn(req, res);
    } catch (err) {
        if (err instanceof auth.AuthError) return res.status(err.status).json({ message: err.message });
        next(err);
    }
};

exports.register = handle(async (req, res) => {
    const user = await auth.register(req.body);
    await auth.setSession(res, user);
    res.status(201).json({ message: 'User registered successfully', user: auth.selfView(user) });
});

exports.login = handle(async (req, res) => {
    const user = await auth.login(req.body);
    await auth.setSession(res, user);
    res.json({ message: 'Logged in successfully', user: auth.selfView(user) });
});

exports.logout = async (req, res) => {
    await auth.clearSession(req,res);
    res.json({ message: 'Logged out successfully' });
};
