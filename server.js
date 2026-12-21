const app = require('./app');
const connectDB = require('./config/db');
require('dotenv').config();

const PORT = process.env.PORT || 5000;

if (!process.env.MONGO_URI || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 ||
    process.env.JWT_SECRET === 'replace-this-local-placeholder') {
    console.error('Set MONGO_URI and a random JWT_SECRET of at least 32 characters before starting.');
    process.exit(1);
}
if (process.env.NODE_ENV === 'production' && !process.env.APP_ORIGIN && !(process.env.RENDER==='true'&&process.env.RENDER_EXTERNAL_URL)) {
    console.error('Set APP_ORIGIN to the public HTTPS origin in production.');
    process.exit(1);
}

// Ensure uniqueness/TTL indexes are ready before serving traffic.
const mongoose=require('mongoose');
const models=[require('./models/User'),require('./models/Post'),require('./models/Project'),require('./models/Connection'),require('./models/Message'),require('./models/Session')];
async function start(){
    const mail=require('./services/mailService');
    mail.origin();
    if(process.env.REQUIRE_EMAIL_VERIFICATION==='true'&&!mail.configured())throw Error('Email verification requires mail delivery.');
    await connectDB();
    await Promise.all(models.map(Model=>Model.init()));
    const server=app.listen(PORT,()=>console.log(`Server running on port ${PORT}`));
    const stop=()=>{
        server.close(()=>mongoose.disconnect().finally(()=>process.exit(0)));
        const timer=setTimeout(()=>{server.closeAllConnections();mongoose.disconnect().finally(()=>process.exit(0))},65000);timer.unref();
    };
    process.once('SIGTERM',stop);process.once('SIGINT',stop);
}
start().catch(error=>{console.error('Startup failed:',error.name);process.exit(1)});
