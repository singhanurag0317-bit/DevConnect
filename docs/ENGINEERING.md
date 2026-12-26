# DevConnect engineering checklist
Audit date: 19 December 2026. Baseline: main at 7f2b698152c5e50e4d0a5357289cd1cbc2f365b2.

## Final acceptance status — 26 December 2026

The agreed portfolio scope is implemented and deployed. [Final runtime code](https://github.com/singhanurag0317-bit/DevConnect/commit/69818193fda5f576c024adb9a6540e111745e6d0) passed [CI](https://github.com/singhanurag0317-bit/DevConnect/actions/runs/51900202737): 29 unit/HTTP tests, 6 MongoDB integration tests and 2 browser tests (37 total, zero failed). The production dependency audit reported zero known vulnerabilities at the time of the run. The isolated browser walkthrough now includes real account verification and password-reset forms with mocked mail, in addition to social and team workflows. Production acceptance separately verified successful registration, verification and password-reset email delivery via Brevo, persisted email ownership, session invalidation and sign-in with the reset credential. The verified-email write policy is enabled and the public demo and database health endpoint are working.

The dated audit and intermediate checkpoints below are historical, not current outstanding tasks. Commercial scale remains outside the portfolio scope: real production load testing, multi-instance events and quotas, an authenticated custom sending domain, and independent security review remain future work. Older database records were not migrated. See [current deployment and limitations](../README.md#deployment) and [interview walkthrough](INTERVIEW.md).

## Baseline audit

The text source tree, package manifest/lockfile, schemas, routes, controllers,
middleware, EJS screens, styles and existing integration test were retrieved from
the pinned GitHub tree. The two binary screenshots were listed but not independently
visually inspected. PR #1 (recruiter walkthrough) and PR #2 (team board) were merged.

| Area | Existing implementation | Findings / next work |
| --- | --- | --- |
| Architecture | CommonJS Express 5, EJS 5, Mongoose 9; server connects before listening | Small monolith; duplicated HTML/API auth + post logic. Extract services and validation before changing frameworks. |
| Authentication | bcrypt, signed seven-day JWT in HTTP-only cookie; register/login/logout; API and view middleware | Body types unchecked; duplicate email race; deleted user could reach protected API; password limit, cookie settings, logout semantics, raw errors need improvement. OAuth, verification, recovery, rate limiting and revocation absent. |
| Data | User (name/email/password/bio), Post (title/content/author/likes), Project (owner/title/pitch/skills/slots/embedded requests) | Public API includes email; profile skills absent. Unique email index; three project indexes. Add post indexes and bounded pagination after measuring. Embedded requests can grow and need capacity controls. |
| Project collaboration | Authenticated board, 100 recent projects, lowercase unique skill input, fixture-only public demo, join/review | Conditional MongoDB update combines owner, pending request and remaining slots; duplicate joins blocked by conditional update. Source confirms guards, but current database concurrency test needs runtime verification. Full teams remain visible; applicant history, deadlines, roles and bookmarks are absent. |
| Matching | Required skill overlap, stable score sort | No persisted profile, explicit skill gaps, role/availability weights; empty requirement list can yield NaN, bounded candidate set is not exhaustive recommendation search. |
| Social | Create, list, read, update/delete JSON posts; EJS create/read/delete/likes | Unbounded feed; author email exposure; EJS edit link has no edit route; toolbar controls have no effect; likes read-modify-save race, Express 5 back redirect issue; comments, connections and personalization absent. |
| UI | Responsive EJS styles and pages; existing demo/README screenshots | Original light design exists; copy overstates feed ranking and lists unverified testimonials. Missing responsive/accessibility re-test, dark mode and several requested pages. |
| Testing | Node test runner project workflow test; package lock | No baseline test script or CI. npm ci succeeded locally using cached packages. No running local MongoDB (integration attempted and blocked before assertions). No dependency vulnerability scan or deployment verified here. |
| Deployment | Local startup documented; environment example, .gitignore | No verified live URL, CI/CD, containerization, health endpoint or real-time host. |

## Architecture decision

Use the existing modular Express monolith and MongoDB for now. Keep server-rendered
pages working; share pure domain services and API contracts first. Add React/TypeScript
incrementally only where client-side state (chat, Kanban) justifies it. Do not add
Redis/BullMQ until real measured workload or cross-instance messaging requires them.

## Delivery checklist (final scope updated 26 December 2026)

- [x] Phase 0: source and GitHub history audit.
- [x] Phase 1: shared services, input validation, central errors, consistent APIs and configuration.
- [x] Phase 2: session revocation, verification/recovery flows and verified production email delivery, permission-aware professional profiles.
- [x] Phase 3: richer project discovery and application lifecycle; preserve atomic last-seat update.
- [x] Phase 4: explainable, tested skill and preference matching; document complexity; no ML claims.
- [x] Phase 5: technical posting, Markdown, comments, connections and cursor feed.
- [x] Phase 6: authorised real-time messaging, notifications and reconnection.
- [x] Phase 7: membership-based workspace, Kanban, milestones and repository links.
- [x] Phase 8: indexes, isolated query plans, concurrency, rate limits, health and reproducible synthetic benchmarks. Real production load checks remain future work.
- [x] Phase 9: responsive original UI, theme and fixture browser checks in passing CI.
- [x] Phase 10: CI, integration, E2E, dependency audit, automated accessibility and bounded-query performance checks within portfolio scope.
- [x] Phase 11: free hosting, separate synthetic demo data and live deployment/transactional email verification.
- [x] Phase 12: README, architecture/schema/API docs, interview prep and labeled fictional preview screenshots.

## Foundation change (first follow-up)

Shared authentication service and session middleware unify HTML/API credentials and
token handling. Public profile/post projections omit email. State-changing requests
reject browser cross-site metadata or mismatching Origin; logout is POST. Validation
and safe errors are a first layer, not a complete security assurance. JWTs still have
seven-day validity (logout clears cookie, not already-issued tokens). Rate limits,
session revocation, full CSRF threat model, password recovery, email verification,
OAuth and production security review remain pending.

## Progress update: matching iteration

- [x] Shared auth service and cookie handling; public API privacy; GitHub Actions test workflow.
- [x] PR #3 merged after unit and real MongoDB integration CI steps succeeded ([run](https://github.com/singhanurag0317-bit/DevConnect/actions/runs/50509355704)).
- [x] Rule-based project recommendation service with configurable skill/role/availability weights and gap explanations.
- [x] Optional project role and weekly-commitment fields; old documents remain supported.
- [x] Public demo and landing messaging reflect actual capabilities, without unverified testimonials.
- [x] PR #4 merged after tests on isolated MongoDB passed ([run](https://github.com/singhanurag0317-bit/DevConnect/actions/runs/50509739741)).
- [x] Persist developer skills, role and availability; public/private profile pages and editing.
- [x] Professional headline, bio, education, experience, location and validated links.
- [x] Small-screen navigation menu; profile detail privacy applied to public post author bio.
- [x] Chromium fixture-based smoke checks at 390px and 1366px on matching, profile and edit screens; expanded match explanations and mobile menu; no horizontal overflow detected. Not a full accessibility or database-backed E2E audit.
- [x] Developer directory and role/skill search.
- [ ] Optional future extensions: avatar upload, skill proficiency, experience weighting, interests, complementary skills; validate ranking quality with labeled evaluation data.
- [x] Core profile, applicant and workspace workflows (see later iterations).

See [MATCHING.md](MATCHING.md) for scoring details and a learning exercise.

## Profile learning checkpoint

User schema fields are additive, avoiding a destructive migration. Profile input is
allowlisted and validated in services/profileService.js; routes/profileRoutes.js and
controllers/userController.js share it. Privacy is enforced server-side, not just hidden
with CSS. The project board loads saved preferences by default. Exercise: implement
a privacy-aware developer directory API that selects only public fields and paginates
without leaking emails or private profile details.

## Acceptance gates

- Unit tests and HTTP regression tests on every branch.
- Dedicated isolated MongoDB integration: duplicate requests, private applicant
  data, owner-only decisions and two concurrent approvals for one slot.
- No production deployment until real database E2E, permissions and security checks.
- Keep changes reviewable and reversible; retain branch history.
- Only report tested results and clearly distinguish synthetic demo data from real users.

## Learning checkpoint

Read services/authService.js -> middlewares/authMiddleware.js -> controllers/authController.js
and routes/viewRoutes.js. Explain a login from form submission to cookie to protected
request, why a public API uses an allowlist, how a unique index prevents simultaneous
duplicate registrations, and why a deleted account must fail even with a valid JWT.
Exercise: implement and test a protected endpoint that returns only the current
user's public name and bio, rejecting a missing or expired JWT.


## Community and discovery iteration (21 December 2026)

- Shared post service validates writes, implements ownership checks, fixes the editor and
  uses idempotent atomic like/unlike operations.
- Added public directory with bounded keyset pages, literal search and a public field
  projection. Private profiles are excluded from discovery.
- Added plain-text comments with owner-only deletion and an atomic per-post cap; Markdown
  uses markdown-it with unsafe HTML and images disabled. Existing plain text is still readable.
- Added bounded single-process IP quotas, security headers and database readiness endpoint.
  These are incremental improvements, not proof of production security.
- Added database-independent and real MongoDB integration scenarios. See CI for actual results.
- Remaining: relationship/connection lifecycle, project workspace, messaging, notifications,
  richer discovery and scaling, full account lifecycle, accessibility review and live deployment.
- ObjectId keyset order is deterministic but only approximately chronological. Literal
  substring search can scan documents; at scale benchmark and add a search index. The
  in-process quotas are not shared across replicas and may need tuning for NAT users.

Dependency audit identified six production dependency advisories. A non-force npm audit fix updated the lockfile; the subsequent production audit reported zero known vulnerabilities at the time of testing. CI now checks high/critical production advisories.


## Networking and collaboration iteration

- Connection request pair is canonical and unique; only the recipient may accept,
  decline a pending incoming request, and either party may disconnect.
- Persistent messages are restricted to accepted connections. A separate collection
  indexes conversation history and unread state. SSE sends refresh hints only;
  reconnects and 15-second reconciliation re-check authorization and state.
- Members-only project workspace derives membership directly from accepted join
  requests. Task writes use membership in the same conditional MongoDB update.
  The owner's repository link, assignment and deletion operations are owner-only.
- Tasks, milestones, due dates, repository links, status columns and project notices
  are implemented. Embedded tasks and join requests are capped at 200 per project.
- Limitations: no shared event broker, no multi-instance instant delivery, no e-mail
  or mobile push, no external GitHub API synchronization, and no drag-and-drop.
  Project matching still uses the latest 100 candidates (optionally filtered).


## Account security and delivery preparation

- Signed cookies now refer to an opaque, hashed server-side session with a TTL.
  Logout revokes the current session and password changes/reset advance an auth
  version so all previously issued sessions fail. Legacy JWT-only cookies must
  sign in again. A bounded session-history cleanup and TTL index reduce stale data.
- Email possession verification and password reset tokens are random, stored only
  as hashes, have expiry times, and are consumed atomically. GET confirmation
  pages do not consume links. SMTP is explicitly optional until a real sender
  is configured. Enable REQUIRE_EMAIL_VERIFICATION only after testing delivery.
- Verification confirms email ownership only; it is not identity verification.
  The password reset response is generic, though synchronous SMTP latency can
  still reveal differences. Production at scale should use a durable email
  outbox, stronger abuse controls and independent security review.
- Content Security Policy forbids inline scripts and cross-origin connections;
  inline styles and Google Fonts remain allowed for the existing interface.
  Index readiness and graceful shutdown are checked on startup.

## Quality, UI and deployment readiness

- Original green visual identity retained; simplified copy, layout widths, mobile
  navigation, visible focus, reduced-motion support and persistent dark-mode preference.
- Browser fixture tests render 16 screens at 390px and 1366px, exercise Markdown
  toolbar and theme persistence; axe checks WCAG A/AA serious/critical findings
  on desktop light and dark screens. Automated checks are not a
  complete accessibility certification.
- A separate browser walkthrough uses two accounts in a disposable MongoDB database
  and tests post/comment, accepted connection, live messaging and project milestone
  workflows; CI status is the source of truth for test outcomes.
- `npm run benchmark:matching` measures the CPU-only ranking function on deterministic
  synthetic inputs. It does not measure database query or network latency.
- Docker and Render configuration are ready; actual hosted app, transactional email,
  external load testing, detailed query plans and operational monitoring remain
  distinct acceptance gates. No production deployment is claimed yet.

## Interview preparation

- Explain the browser → Express route → authorization/service → Mongoose → MongoDB
  path using one real workflow rather than claiming microservices.
- Explain the conditional last-seat update and canonical connection unique index.
- Describe the three weighted matching factors, missing-data renormalization,
  stable ordering and why the score is a heuristic rather than AI accuracy.
- Explain why SSE carries hints rather than private data, and how reconnect/polling
  handles missed events. A shared event bus would be required for multi-instance push.
- Explain the difference between a signed cookie and an actively revocable session.
- Discuss the bounded arrays, keyset pagination and indexes; explain the migration
  path if usage exceeds the current caps.

Exact skill and role directory filters now have compound cursor-order indexes. The separate isolated MongoDB performance test seeds 2,500 synthetic records per collection and checks bounded index/document examination for feed, author, conversation and exact directory lookups; it deliberately does not enforce timing thresholds or model real service traffic.
