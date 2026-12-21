# Architecture and design decisions

DevConnect is a modular Express monolith with EJS server-rendered pages,
a JSON API for interactive actions, and MongoDB as the source of truth.

```mermaid
flowchart LR
    B[Browser: EJS pages and JS] -->|HTTPS + session cookie| A[Express routes]
    A --> M[Validation, origin and auth middleware]
    M --> S[Domain services]
    S --> D[(MongoDB)]
    S --> E[Bounded in-process event hub]
    E -->|SSE refresh hints| B
    B -->|Fetch authorized JSON| A
    S -->|Verification and recovery| T[Transactional email provider]
```

## Ownership and schema

| Collection | Relationships and invariants |
| --- | --- |
| Users | Unique normalized email; public projection excludes credentials; optional professional profile fields |
| Sessions | Hashed opaque token identifier, user reference, expiry TTL; revocable; auth version binds session to credential lifecycle |
| Posts | Author reference, Markdown content, atomic set of likes and bounded comments; author-only modification |
| Projects | Owner, required skills and role; atomic request decisions and capacity, member-only tasks and milestones |
| Connections | Unique canonical pair; requester/recipient roles and pending/accepted/closed state |
| Messages | Accepted connection reference; sender/recipient; indexed cursor history and read timestamp |

## Workflow: join a team

```mermaid
sequenceDiagram
    participant A as Applicant
    participant X as Express
    participant M as MongoDB
    participant O as Owner
    A->>X: Submit request
    X->>M: Conditional push if open, has slots, not duplicate
    X-->>O: SSE refresh hint
    O->>X: Review request
    X->>M: Conditional status update + reserve one slot
    M-->>X: Modified count
    X-->>A: Decision notification
    A->>X: Open workspace
    X->>M: Authorize accepted membership
```

If two applicants compete for the last spot, the conditional write admits only
one. The database predicate, not a disabled client button, enforces membership.
Notification events are refresh hints: a client fetches actual data only after
authorization. Persistent records survive restarts; in-process hints do not.
Reconnection and periodic reconciliation bridge that gap.

## API contract

Authenticated writes use the session cookie and same-origin request policy.
Validation errors use 400, failed authentication 401, forbidden actions 403,
missing resources 404 and state conflicts 409 where applicable. The JSON API
returns safe error messages; HTML routes may redirect or return an error page/text.

| Method and path | Purpose |
| --- | --- |
| POST /api/auth/register, /login, /logout | Register, sign in and revoke the current session |
| GET /api/users | Public developer directory, optional q, skill, role, limit, before |
| GET /api/users/:id | Public fields; owner can access private profile |
| PUT /api/users/:id | Edit own allowlisted profile |
| GET /api/posts | Keyset feed (limit, before) |
| GET /api/posts/:id | Read a post |
| POST /api/posts | Create (title, content) |
| PUT /api/posts/:id | Author-only edit |
| DELETE /api/posts/:id | Author-only delete |
| PUT /api/posts/:id/like | Set liked boolean |
| POST /api/posts/:id/comments | Add plain-text content |
| DELETE /api/posts/:id/comments/:commentId | Remove own comment |
| GET /api/network/summary | Pending requests, unread messages, project notices |
| GET /api/network/events | Authenticated SSE refresh hints |
| GET /api/network/:id/messages | Participant-only bounded message history |
| POST /api/network/:id/messages | Send text to accepted connection |
| POST /api/network/:id/read | Mark received messages through cursor read |
| GET /health | Process database readiness |

Projects and account lifecycle additionally use server-rendered HTML forms;
see routes/projects.js and routes/account.js for their endpoints and inputs.

## Scale and performance

- Feed and conversations use keyset rather than offset pagination. Exact developer
  skill and role filters have compound indexes ordered by the same cursor.
- The recommendation board ranks up to 100 newest matching candidates; scoring
  normalizes each skill once and sorts deterministically.
- Embedded requests, comments and tasks are bounded. Separate collections would
  be appropriate when growth requires independent indexes or unbounded history.
- Synthetic test data in CI exercises index selection with execution statistics;
  an application load test against a real hosted instance is still a later gate.
- For multi-instance scale, use shared rate limits and an event bus. MongoDB remains
  authoritative. Move email delivery to a durable outbox before major traffic.
- Avoid claiming availability guarantees, exhaustive search, identity verification,
  AI matching accuracy or end-to-end encryption that the implementation does not offer.

See [matching details](MATCHING.md), [engineering checklist](ENGINEERING.md) and
[deployment](DEPLOYMENT.md).
