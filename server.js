const app = require('./app');
const connectDB = require('./config/db');
require('dotenv').config();

const PORT = process.env.PORT || 5000;

if (!process.env.MONGO_URI || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 ||
    process.env.JWT_SECRET === 'replace-this-local-placeholder') {
    console.error('Set MONGO_URI and a random JWT_SECRET of at least 32 characters before starting.');
    process.exit(1);
}
if (process.env.NODE_ENV === 'production' && !process.env.APP_ORIGIN) {
    console.error('Set APP_ORIGIN to the public HTTPS origin in production.');
    process.exit(1);
}

// Connect to MongoDB first, then start server
connectDB().then(() => {
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
});