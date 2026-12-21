const express = require('express');
const cookieParser = require('cookie-parser');
require('dotenv').config();

const app = express();
const mongoose = require('mongoose');
const { InputError } = require('./services/pagination');
const { authLimit, writeLimit } = require('./middlewares/rateLimit');
const proxyHops = process.env.TRUST_PROXY_HOPS;
if (proxyHops && /^[1-9]$/.test(proxyHops)) app.set('trust proxy', Number(proxyHops));

// Middleware
app.disable('x-powered-by');
app.use((req,res,next) => {
    res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"});
    if (process.env.NODE_ENV === 'production') res.set('Strict-Transport-Security','max-age=31536000');
    next();
});
app.use((req,res,next) => ['POST','PUT','PATCH','DELETE'].includes(req.method) ? writeLimit(req,res,next) : next());
app.post(['/auth/login','/auth/register','/api/auth/login','/api/auth/register'], authLimit);
app.get('/health', (req,res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({status: ready ? 'ready' : 'unavailable'});
});
app.use(require('./middlewares/requestSecurity'));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(cookieParser());
app.use(express.static('public'));

// View engine
app.set('view engine', 'ejs');
app.set('views', './views');

// API Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/posts', require('./routes/postRoutes'));
const network = require('./routes/network');
app.use('/api/network', network.api);
app.use('/network', network.router);
app.use('/account', require('./routes/account'));

// View Routes (EJS pages)
app.use('/', require('./routes/viewRoutes'));

// Never return raw database errors or stack traces to clients.
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err instanceof InputError ? err.status : [400, 413, 415].includes(err.status) ? err.status : 500;
    const message = err instanceof InputError ? err.message : status === 500 ? 'Internal server error' : 'Invalid request';
    if (status === 500) console.error('Request failed:', req.method, req.path, err.name);
    if (req.path.startsWith('/api/')) return res.status(status).json({ message });
    res.status(status).send(message);
});

module.exports = app;