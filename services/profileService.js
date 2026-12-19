const { ROLES, normalizeSkills } = require('./matchingService');
const PUBLIC_FIELDS = 'name bio headline skills preferredRole weeklyHours githubUrl linkedinUrl portfolioUrl education experience location profileVisibility createdAt';
const validId = id => typeof id === 'string' && /^[0-9a-f]{24}$/i.test(id);

class ProfileError extends Error {}

function profileUpdate(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ProfileError('Invalid profile.');
    const result = {};
    const setText = (field, max, required = false) => {
        if (body[field] === undefined) return;
        if (typeof body[field] !== 'string' || body[field].trim().length > max ||
            (required && !body[field].trim())) throw new ProfileError('Check ' + field + '.');
        result[field] = body[field].trim();
    };
    setText('name',80,true);
    setText('headline',100);
    setText('bio',500);
    setText('education',120);
    setText('experience',500);
    setText('location',100);
    if (body.skills !== undefined) {
        if (typeof body.skills !== 'string' && !(Array.isArray(body.skills) && body.skills.every(s => typeof s === 'string')))
            throw new ProfileError('Enter skills as a comma-separated list.');
        const skills = normalizeSkills(body.skills);
        if (skills.length > 30 || skills.some(s => s.length > 24)) throw new ProfileError('Use up to 30 skills, each at most 24 characters.');
        result.skills = skills;
    }
    if (body.preferredRole !== undefined) {
        if (body.preferredRole !== '' && !ROLES.includes(body.preferredRole)) throw new ProfileError('Choose a valid role.');
        result.preferredRole = body.preferredRole;
    }
    if (body.weeklyHours !== undefined) {
        const hours = body.weeklyHours;
        if (hours === '' || hours === null) result.weeklyHours = null;
        else if ((typeof hours === 'string' && /^(?:[0-9]|[1-3][0-9]|40)$/.test(hours)) ||
            (Number.isInteger(hours) && hours >= 0 && hours <= 40)) result.weeklyHours = Number(hours);
        else throw new ProfileError('Enter 0–40 available hours per week.');
    }
    if (body.profileVisibility !== undefined) {
        if (!['public','private'].includes(body.profileVisibility)) throw new ProfileError('Choose a valid visibility.');
        result.profileVisibility = body.profileVisibility;
    }
    for (const [field, hosts] of [['githubUrl',['github.com','www.github.com']],['linkedinUrl',['linkedin.com','www.linkedin.com']],['portfolioUrl',null]]) {
        if (body[field] === undefined) continue;
        if (typeof body[field] !== 'string' || body[field].length > 300) throw new ProfileError('Check ' + field + '.');
        if (!body[field].trim()) { result[field] = ''; continue; }
        let url;
        try { url = new URL(body[field].trim()); } catch { throw new ProfileError('Use a valid HTTPS URL.'); }
        if (url.protocol !== 'https:' || url.username || url.password || (hosts && !hosts.includes(url.hostname)))
            throw new ProfileError('Use an HTTPS URL on the correct website.');
        result[field] = url.href;
    }
    if (!Object.keys(result).length) throw new ProfileError('No supported profile fields were provided.');
    return result;
}

function canViewProfile(profile, viewer) {
    return !!profile && (profile.profileVisibility !== 'private' || String(profile._id) === String(viewer?._id));
}

module.exports = { PUBLIC_FIELDS, validId, ProfileError, profileUpdate, canViewProfile };
