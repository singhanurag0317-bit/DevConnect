# Explainable project matching

DevConnect uses a deterministic, configurable weighted heuristic, not trained ML.
A fit percentage describes the rules below; it is not an estimate of recruitment success.

## Formula

Compare skills case-insensitively as unique normalized tags. The selected role is an exact
match from a shared list; availability compares available hours with the expected commitment.

| Factor | Default weight | Factor value |
|---|---:|---|
| Skills | 70 | matching unique required skills / unique required skills |
| Role | 20 | 1 for same role, otherwise 0 |
| Availability | 10 | min(1, available hours / required hours) |

Only factors with comparable inputs on both sides are included. Their weights are
renormalized by the sum of the active weights. An omitted preference is unknown, not a
failure. Explicit zero availability is different from omitted availability; it scores zero
when commitment is known. With no active positive weight, score is unavailable.

Score = 100 × sum(active weight × factor value) / sum(active weights).

## Example

Required skills: React, Node.js, MongoDB, Git. Developer: React, MongoDB, Git.
Required role: Full stack; developer's preferred role: Full stack. Expected 8 hours;
developer available 4 hours.

- Skills: 3/4 = 0.75; 0.75 × 70 = 52.5 points. Missing: Node.js.
- Role: 1 × 20 = 20 points.
- Availability: 4/8 = 0.5; 0.5 × 10 = 5 points.
- Combined fit: **77.5%**. With only skills supplied, skill weight is 100% and fit is 75%.

The UI rounds the final score and breakdown. Scores calculated using different active
factors are not directly equivalent evidence of suitability; inspect the explanation.

## Implementation and complexity

- `services/matchingService.js`: normalize, score, and rank. Default weights can be
  overridden by callers passing non-negative finite numbers. No dependency on MongoDB.
- `routes/projects.js`: validates preference inputs, loads up to 100 recent candidates,
  and ranks. Public demo uses fictional fixtures; persistent board requires sign-in.
- `models/Project.js`: optional role and hours fields, backwards-compatible for old projects.
- `views/pages/projects.ejs`: displays scores, factors, matching tags and missing skills.
- `tests/matching.test.js`: exact calculations, edge cases, validation and public demo.
- `tests/projects.test.js`: persistence, privacy, duplicate joins and concurrent approval.

For D unique developer skills, P projects, and S total required skill entries on those
projects, one developer skill set costs O(D) expected build time; project normalization
and hash membership checks cost O(S) expected; sorting P scored objects costs O(P log P).
Space is O(D + S + P) for normalized sets, explanations and scored project objects, plus
the input data. Exact role matching and numeric availability are constant-time per project.

## Trade-offs and next steps

Projects are selected from a bounded recent set, not a global search; equal scores preserve
the retrieved order. Skills use literal tags, not semantic aliases (JS vs JavaScript).
Saved developer preferences are used as defaults; experience, interest, complementary skills, learned weights,
validation dataset and developer recommendations remain unimplemented. Full projects can appear in the board,
but existing join and acceptance conditions still guard vacancies. Scores do not override
server authorization.

## Practice

Implement `scoreProject` using a JavaScript Set. Write tests for duplicate tags, no skills,
one missing skill, matching vs nonmatching role, and 0/4/8 available hours. Explain why a
hash set avoids scanning the developer skill list for every project skill.
