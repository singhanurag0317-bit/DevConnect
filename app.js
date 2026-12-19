const express = require('express');
const cookieParser = require('cookie-parser');
require('dotenv').config();

const app = express();

// Middleware
app.disable('x-powered-by');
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

// View Routes (EJS pages)
app.use('/', require('./routes/viewRoutes'));

// Never return raw database errors or stack traces to clients.
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = [400, 413, 415].includes(err.status) ? err.status : 500;
    if (status === 500) console.error('Request failed:', req.method, req.path, err.name);
    if (req.path.startsWith('/api/')) return res.status(status).json({ message: status === 500 ? 'Internal server error' : 'Invalid request' });
    res.status(status).send(status === 500 ? 'Something went wrong. Please try again.' : 'Invalid request.');
});

module.exports = app;