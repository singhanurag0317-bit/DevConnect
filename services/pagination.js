const { validId } = require('./profileService');

class InputError extends Error {
    constructor(message, status = 400) { super(message); this.status = status; }
}

function pageOptions(query = {}, max = 50, defaultLimit = 20) {
    const limit = query.limit === undefined ? defaultLimit : query.limit;
    if ((typeof limit !== 'string' && typeof limit !== 'number') ||
        !/^[1-9]\d*$/.test(String(limit)) || Number(limit) > max) throw new InputError('Invalid page size.');
    const before = query.before;
    if (before !== undefined && !validId(before)) throw new InputError('Invalid page cursor.');
    return { limit: Number(limit), before };
}

// ObjectId descending gives a deterministic, indexed keyset; concurrent inserts
// above the cursor do not shift already-loaded pages.
async function page(Model, filter, options, fields, populate) {
    const criteria = { ...filter, ...(options.before && { _id: { $lt: options.before } }) };
    let query = Model.find(criteria).sort({ _id: -1 }).limit(options.limit + 1);
    if (fields) query = query.select(fields);
    if (populate) query = query.populate(...populate);
    const rows = await query.lean();
    const items = rows.slice(0, options.limit);
    return { items, nextCursor: rows.length > options.limit ? String(items.at(-1)._id) : null };
}
module.exports = { InputError, pageOptions, page };
