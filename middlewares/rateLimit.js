// Bounded single-process fixed-window limiter; do not silently evict active keys.
// Multi-instance hosting needs a shared store and correctly configured proxy trust.
function limiter({ max, windowMs, capacity = 10000, clock = Date.now }) {
    const buckets = new Map();
    let nextSweep = 0;
    return (req, res, next) => {
        const now = clock();
        if (now >= nextSweep) {
            for (const [key, entry] of buckets) if (entry.until <= now) buckets.delete(key);
            nextSweep = now + windowMs;
        }
        const key = req.ip;
        let entry = buckets.get(key);
        if (!entry || entry.until <= now) {
            if (!entry && buckets.size >= capacity) {
                res.set('Retry-After', String(Math.ceil(windowMs / 1000)));
                return res.status(503).send('Temporarily busy. Please try again later.');
            }
            entry = { count: 0, until: now + windowMs };
            buckets.set(key, entry);
        }
        if (entry.count >= max) {
            res.set('Retry-After', String(Math.max(1, Math.ceil((entry.until - now) / 1000))));
            return res.status(429).send('Too many requests. Please try again later.');
        }
        entry.count++;
        next();
    };
}
const authLimit = limiter({ max: 25, windowMs: 15 * 60_000 });
const writeLimit = limiter({ max: 120, windowMs: 60_000 });
module.exports = { limiter, authLimit, writeLimit };
