// Deterministic fit heuristic, not a prediction or ML accuracy measurement.
const DEFAULT_WEIGHTS = Object.freeze({ skills: 70, role: 20, availability: 10 });
const ROLES = Object.freeze(['Frontend', 'Backend', 'Full stack', 'Mobile', 'Data / ML', 'Design', 'DevOps', 'Other']);
const normalize = value => typeof value === 'string' ? value.trim().toLowerCase() : '';

function normalizeSkills(input) {
    const values = typeof input === 'string' ? input.split(',') : Array.isArray(input) ? input : [];
    return [...new Set(values.map(normalize).filter(Boolean))];
}

function calculate(project, developer, known, weights) {
    const required = normalizeSkills(project.skills);
    const matches = required.filter(skill => known.has(skill));
    const missing = required.filter(skill => !known.has(skill));
    const factors = [];
    const add = (key, label, value) => {
        const weight = weights[key];
        if (!Number.isFinite(weight) || weight < 0) throw new TypeError('Matching weights must be finite and non-negative');
        factors.push({ key, label, value, weight });
    };
    if (required.length && known.size) add('skills', 'Required skills', matches.length / required.length);
    if (normalize(project.requiredRole) && normalize(developer.role)) {
        add('role', 'Preferred role', Number(normalize(project.requiredRole) === normalize(developer.role)));
    }
    if (Number.isFinite(project.weeklyHours) && project.weeklyHours > 0 &&
        Number.isFinite(developer.weeklyHours) && developer.weeklyHours >= 0) {
        add('availability', 'Weekly availability', Math.min(1, developer.weeklyHours / project.weeklyHours));
    }
    const totalWeight = factors.reduce((sum, factor) => sum + factor.weight, 0);
    const breakdown = factors.map(factor => ({
        ...factor,
        effectiveWeight: totalWeight ? factor.weight / totalWeight : 0,
        points: totalWeight ? factor.value * factor.weight / totalWeight * 100 : 0
    }));
    return {
        required, matches, missing, breakdown,
        score: totalWeight ? Math.min(100, breakdown.reduce((sum, factor) => sum + factor.points, 0)) : null
    };
}

function scoreProject(project, developer, weights = DEFAULT_WEIGHTS) {
    return calculate(project, developer, new Set(normalizeSkills(developer.skills)), weights);
}

function rankProjects(projects, developer, weights = DEFAULT_WEIGHTS) {
    // Normalize developer skills once; relative order for equal scores is stable.
    const known = new Set(normalizeSkills(developer.skills));
    return projects.map(project => {
        const match = calculate(project, developer, known, weights);
        return { ...project, match, matches: match.matches };
    }).sort((a, b) => (b.match.score ?? -1) - (a.match.score ?? -1));
}

module.exports = { DEFAULT_WEIGHTS, ROLES, normalizeSkills, scoreProject, rankProjects };
