// Browser cross-site form submissions must not mutate cookie-authenticated state.
// Non-browser API clients can omit Origin; they do not send ambient browser cookies.
module.exports = (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.get('origin');
    const allowed = process.env.APP_ORIGIN || (process.env.RENDER==='true'?process.env.RENDER_EXTERNAL_URL:null) || `${req.protocol}://${req.get('host')}`;
    if (req.get('sec-fetch-site') === 'cross-site' || (origin && origin !== allowed)) {
        return res.status(403).send('Cross-origin request blocked.');
    }
    next();
};
