# DevConnect

Find teammates by skills, role and weekly availability. Each recommendation shows how those three factors affect the score. Once a team forms, members can share engineering notes and work together in a project workspace.

**[Live application](https://devconnect-1y5l.onrender.com/)** · [Interactive matching demo](https://devconnect-1y5l.onrender.com/projects/demo) · [Readiness endpoint](https://devconnect-1y5l.onrender.com/health)

**Stack:** Node.js · Express · EJS · MongoDB · Mongoose · Server-Sent Events · Brevo · Playwright · GitHub Actions

![Current matching board with fictional teams and an expanded fit explanation](docs/matching-preview.webp)

## Try matching without an account

1. Open the [demo](https://devconnect-1y5l.onrender.com/projects/demo) and enter `react, node.js` under **Your skills**.
2. Select **Full stack**, set weekly availability to 6 hours and choose **Find matches**.
3. Change just the hours and compare the score breakdowns for the same three fictional teams.

[Scoring rules](docs/MATCHING.md) · [Test for two approvals competing for the last spot](tests/projects.test.js#L82-L89)

## Engineering highlights

| Feature | Implementation evidence |
| --- | --- |
| Explainable recommendations | [Weighted skill, role and availability scoring](docs/MATCHING.md); up to 100 recent candidates; per-factor explanations |
| Reliable project recruitment | [Atomic MongoDB approval and last-seat race test](tests/projects.test.js) |
| Real-time collaboration | [Authorized connections, persistent messages and SSE refresh hints](docs/ARCHITECTURE.md); member-only Kanban workspaces |
| Account security | [Revocable sessions and single-use recovery tokens](services/accountService.js), secure cookies, ownership checks and verified-email write policy |
| Quality and deployment | [37 passing tests across three suites](https://github.com/singhanurag0317-bit/DevConnect/actions/runs/51900202737); Render and MongoDB Atlas; public readiness endpoint |

[Architecture and API contract](docs/ARCHITECTURE.md) · [Interview walkthrough and design trade-offs](docs/INTERVIEW.md) · [Deployment and operations](docs/DEPLOYMENT.md)

## Publish a note locally

1. Open the app and create a **local test account**. Use a fictional address such as `demo@example.test`.
2. Sign in and publish a short note. Example: **When to paginate a feed**: “Return the newest 20 posts first. Load the rest as the reader scrolls.”
3. Open **Explore** to find the note in the community feed. Open its detail page to see the author and the full text.

![DevConnect dashboard showing a sample engineering note, captured locally with fictional data](docs/dashboard-preview.webp)

The screenshots use fictional data.

## Run locally

You’ll need **Node.js 22 or newer** and a local MongoDB instance.

```sh
git clone https://github.com/singhanurag0317-bit/DevConnect.git
cd DevConnect
npm ci
```

Copy [`.env.example`](.env.example) to `.env`. Update `MONGO_URI` if your local database uses a different address, then set `JWT_SECRET` to your own long random value. Keep `.env` out of Git.

```sh
npm start
```

Open [localhost:5000](http://localhost:5000). The app connects to MongoDB before accepting requests.

## How a post gets from form to feed

| Step | Where to look |
| --- | --- |
| Show the write form and handle its submission | [EJS form](views/pages/createPost.ejs) and [Express view routes](routes/viewRoutes.js) |
| Store the post with its author and timestamps | [Mongoose post model](models/Post.js) |
| Query posts newest-first and render the community feed | [Express view routes](routes/viewRoutes.js) and [Explore template](views/pages/explore.ejs) |

The [API routes](routes/postRoutes.js) expose separate JSON endpoints for posts. Use synthetic data for local evaluation and fictional demo content, not private information or production data.

## Find teammates


After starting the app, open [the interactive demo](http://localhost:5000/projects/demo). Switch the skills from React and Node.js to Python and SQL to see the team order change. The sample teams are fictional.

For the persistent board, sign in at `/projects` and publish a brief with 1–10 openings and optional role and weekly time commitment. Use a second test account to request a spot. The owner can accept or decline under **My projects & requests**. Only the requester and owner see a request's note.

The board ranks up to 100 recent projects by an explainable fit score: skill coverage, optional role and weekly availability. See [the matching algorithm](docs/MATCHING.md) for exact scoring, complexity and limitations. MongoDB checks ownership, pending status and remaining capacity in one update before assigning a spot. Run `node --test tests/projects.test.js` against local MongoDB (or set TEST_MONGO_URI). The test creates and removes a uniquely named test database.


## Developer profiles

![Developer profile rendered with a fictional local account](docs/profile-preview.webp)

Sign in, open your avatar (or **Menu → Profile** on mobile), and edit your profile.
Save your skills, preferred role and weekly availability. The project board uses these
as defaults; query filters can override them without altering the saved profile.
The public profile URL is `/developers/:id`. Choose private visibility to hide profile
details from other people; public authorship and project participation still show names.
Professional links accept HTTPS only.

## Developer directory and community
Open `/developers` to search public profiles by name, headline, exact normalized skill or role.
The directory never selects email addresses, passwords or private profiles. Public posts
and comments still show author names, even when their profiles are private. A post can be
edited or deleted only by its author; comments are plain text and only the comment writer
can remove them. Posts support Markdown headings, emphasis and fenced code blocks; raw
HTML and images are not rendered. Likes are explicit, idempotent actions.

Feeds and the developer directory return 20 records by default, with a maximum page size
of 50 and an ObjectId keyset cursor. The API returns `nextCursor` (null on the final page).
Pages are ordered by descending ObjectId, not exact timestamp. The public directory uses
literal, case-insensitive name/headline substring search and exact role/skill filters.

| API | Purpose |
| --- | --- |
| GET /api/users?q=alex&skill=react&role=Frontend | Discover public developer profiles |
| GET /api/posts?limit=20&before=… | Read a bounded post page |
| PUT /api/posts/:id/like | Set liking state with JSON `liked: true` or `false` |
| POST /api/posts/:id/comments | Add a comment with JSON `content` |
| DELETE /api/posts/:id/comments/:commentId | Delete your own comment |
| GET /health | Database connection readiness (200/503) |

## Engineering notes

- [Architecture, schema and API contract](docs/ARCHITECTURE.md)
- [Technical audit and development checklist](docs/ENGINEERING.md)
- `npm test` runs database-independent validation tests and HTTP regression tests with mocked persistence.
- `npm run test:integration` requires a dedicated local test MongoDB instance. It creates and drops uniquely named synthetic databases and runs bounded query-plan checks; never use a production connection.
- New registration requires at least 8 characters and at most 72 UTF-8 bytes. Existing passwords are not rewritten.
- Public profile and post API responses omit email addresses. Logout is a POST action.
- Set `NODE_ENV=production` and `APP_ORIGIN` (exact public HTTPS origin, no trailing slash) when deploying; cookies are Secure in production. Use a random JWT secret of at least 32 characters.

- Auth attempts are limited to 25 per IP per 15 minutes and writes to 120 per IP per minute.
  The bounded, in-memory limiter is for a single process; use a shared store for replicas.
  Configure TRUST_PROXY_HOPS only after verifying the reverse proxy topology. The client
  must not be able to forge the effective address. These limits are not a security audit.
- Comments are stored in the parent document with an atomic 200-comment cap. Before
  scaling beyond that, migrate comments to a separate indexed collection. Feed queries
  exclude comment contents.


## Connections and messages

Search public profiles at `/developers`, open a profile and send a connection
request. Incoming requests appear in **Network**; only the recipient accepts.
Either person can remove an accepted connection. Closed requests can be renewed
after 24 hours. Only accepted connections can send or view persisted message
history. If reaccepted, the previous history becomes available again.
The in-app badge shows incoming requests and unread messages. Server-sent events
(SSE) carry only refresh hints; authenticated JSON endpoints read the actual
messages. The browser reconciles every 15 seconds and on reconnection. The
in-process event hub is bounded and supports immediate refresh on one instance;
cross-instance delivery uses the periodic reconciliation, not a shared push bus.
Messages are plain text, paginated by ObjectId, with read receipts; no push/email
delivery or end-to-end encryption is claimed.


## Project workspaces

A project owner or an accepted applicant can open the workspace from **My projects
& requests**. Pending or declined applicants cannot read or change its contents.
Add tasks and milestones with an optional date or assignee; move them through
To do, In progress and Done. The owner can update GitHub repository links,
reassign or delete tasks, and pause/reopen recruitment. An applicant can withdraw
a pending request. The Network badge includes pending project reviews and unseen
application decisions. Mark decisions seen from My projects & requests.
The board uses a bounded embedded task array with conditional membership checks;
at high scale, migrate tasks into their own collection. Repository links only
point to GitHub; the application does not fetch repository data or credentials.


## Account security

Session cookies now require a corresponding unexpired server-side session;
logout revokes that session. Changing or resetting a password invalidates all
previous sessions. Users with older JWT-only cookies must sign in again.
Account settings contains email ownership verification and password change.
Password recovery is available from sign in when transactional email is configured. For SMTP, set
SMTP_HOST, SMTP_PORT (465 or 587), SMTP_USER, SMTP_PASS and MAIL_FROM through your
host's secret manager, and APP_ORIGIN to the exact application origin. Never
commit credentials. On Render use Brevo or Resend over HTTPS as documented in [Deployment and operations](docs/DEPLOYMENT.md) instead. Brevo requires BREVO_API_KEY and BREVO_SENDER_EMAIL; the sender must be verified. Free-mail sending domains may be rewritten by the provider. The application can run without email delivery; enable
REQUIRE_EMAIL_VERIFICATION=true only after successfully testing mail delivery. Account-action pages use origin-only referrers to keep recovery tokens out of Referer without disabling same-origin form protection.

## Deployment

See [Deployment and operations](docs/DEPLOYMENT.md) for Docker Compose, Render, MongoDB Atlas and transactional email setup. Use `npm run smoke` to check a local or hosted application.

The live application runs on Render Free with MongoDB Atlas Free in Oregon and Brevo for transactional email. Runtime commit [`6981819`](https://github.com/singhanurag0317-bit/DevConnect/commit/69818193fda5f576c024adb9a6540e111745e6d0) was deployed and verified on **26 December 2026**.

| Acceptance check | Result |
| --- | --- |
| Production build and database readiness | Healthy; `/health` returned `{"status":"ready"}` |
| Public matching board | Live demo ranked the Python/SQL team first when skills changed |
| Account registration and sign-in | Successful with a consenting test account |
| Email verification and recovery | Both transactional messages reached the inbox; account showed Verified; password reset revoked the previous session and sign-in with the new credential succeeded |
| Verified-email policy | Enabled in production; verified user retained access to publishing; unverified writes and token reuse covered by integration tests |
| Automated quality checks | [29 unit/HTTP + 6 isolated MongoDB integration + 2 browser tests](https://github.com/singhanurag0317-bit/DevConnect/actions/runs/51900202737), 37 passed and zero failed; the production dependency audit reported zero known vulnerabilities at test time |

The public matching demo remains accessible without registration. Screenshots and CI use fictional data. Free compute can sleep after inactivity; this is a portfolio deployment, not an availability guarantee. The hosted database is newly provisioned and older records were not migrated. Brevo uses a verified free-mail sender that may be rewritten to its provider-managed sending domain; a custom authenticated domain and shared production-scale infrastructure are future improvements. No production load-test or independent security-audit claim is made.

## Browser verification and benchmark

```sh
npx playwright install --with-deps chromium
npm run test:layout
npm run test:browser   # needs disposable MongoDB; TEST_MONGO_URI may be set
npm run benchmark:matching
```

The fixture test checks 16 screens at mobile and desktop widths, the editor,
theme persistence and automated accessibility criteria in both themes. The full browser
walkthrough uses two fictional accounts, a dedicated temporary database, and mocked transactional email delivery to verify account forms and recovery end-to-end. The live email delivery check above is separate.
The matching benchmark reports synthetic CPU-only timings for repeatable
candidate counts; it is not a production latency or throughput claim.
