const User = require('../models/User');
const { ROLES } = require('./matchingService');
const { InputError, pageOptions, page } = require('./pagination');
const DIRECTORY_FIELDS = 'name headline skills preferredRole weeklyHours location';
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function directoryFilters(query = {}) {
    const { q = '', skill = '', role = '' } = query;
    if (typeof q !== 'string' || q.trim().length > 80 ||
        typeof skill !== 'string' || skill.trim().length > 24 ||
        typeof role !== 'string' || (role && !ROLES.includes(role))) throw new InputError('Check your search filters.');
    const search = { q: q.trim(), skill: skill.trim().toLowerCase(), role };
    const filter = { profileVisibility: { $ne: 'private' } };
    if (search.q) {
        const regex = new RegExp(escapeRegex(search.q), 'i');
        filter.$or = [{ name: regex }, { headline: regex }];
    }
    if (search.skill) filter.skills = search.skill;
    if (role) filter.preferredRole = role;
    return { filter, search };
}

async function discover(query) {
    const { filter, search } = directoryFilters(query);
    const { items, nextCursor } = await page(User, filter, pageOptions(query), DIRECTORY_FIELDS);
    return { developers: items, nextCursor, search };
}
module.exports = { discover, directoryFilters, DIRECTORY_FIELDS };
