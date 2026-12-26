# DevConnect — project walkthrough and interview brief

## One-sentence summary

DevConnect is a full-stack developer collaboration platform that matches developers to projects by explainable skill, role and time-availability scores, supports permission-aware team recruitment, and provides persistent messaging, community posts and collaborative workspaces.

**Live:** https://devconnect-1y5l.onrender.com/  
**Interactive demo:** https://devconnect-1y5l.onrender.com/projects/demo  
**Runtime evidence:** [26 December 2026 CI](https://github.com/singhanurag0317-bit/DevConnect/actions/runs/51900202737)

## Two-minute recruiter walkthrough

1. Open the public matching demo. Choose React and Node.js, then change to Python and SQL. Explain why the ranked fictional projects change and expand “Why this match?”.
2. In the signed-in experience, show **Developers** (role/skill search), your professional profile, and **Projects** (project board and join requests).
3. Explain how an accepted member gains workspace access. Show the three task states, project milestones and GitHub repository link using a consenting or isolated test account.
4. Explain **Network** and real-time messaging: only accepted connections can exchange messages and read persisted history.
5. Show the [architecture](ARCHITECTURE.md), [matching rules](MATCHING.md) and successful CI. The public demo and preview screenshots use fictional teams and accounts; do not publish private test data for a walkthrough.

## Engineering questions worth preparing

| Question | Implementation to explain |
| --- | --- |
| How is the match score calculated? | Three default weights: skill overlap 70, role 20, availability 10. Missing comparable fields are excluded and weights renormalized. The deterministic heuristic reports factor-level explanations, not AI predictions. |
| What happens if two people are approved for the last slot? | A conditional MongoDB update requires ownership, pending request state and available capacity in the same write. Only the matching update succeeds. See [project tests](../tests/projects.test.js). |
| Why use SSE instead of WebSockets? | Server-to-client refresh hints are one-way, with message writes through authenticated HTTP. Authorized clients fetch actual persisted messages and reconcile after reconnects. A shared event bus would be needed for multi-instance delivery. |
| How do sessions and account recovery work? | Secure HTTP-only cookies carry signed JWTs with opaque session identifiers. The server stores hashed session identifiers and revokes sessions; password reset increments the auth version. Verification/recovery tokens are random, hashed at rest, expiring and one-use. Email verification is required for protected writes in production. |
| How are private data and writes protected? | Public projections exclude credentials and email; private profiles are excluded from directory search. Ownership/accepted-membership predicates guard protected actions. Cross-site requests and mismatching Origin are rejected; account forms use origin-only referrers to avoid token URL leakage. |
| Why keyset pagination and indexes? | Pages return bounded records using ObjectId cursors instead of large offsets. Feed, author, conversation, and exact role/skill lookups have indexed query paths verified with isolated synthetic data. |
| How would the app scale? | Replace in-process quotas/events with a shared store and event bus; move bounded embedded tasks/comments into separate indexed collections as growth requires; introduce a durable email outbox and load testing. Avoid premature microservices. |

## Verified quality results

- CI: 29 unit/HTTP tests + 6 isolated MongoDB integration tests + 2 Chromium browser tests; **37 passed, 0 failed**.
- Browser coverage: 16 screens checked at mobile and desktop widths, theme persistence, accessibility checks, messaging, recruitment, task workflow and account verification/recovery (mocked email).
- Production smoke: healthy database readiness, live interactive matching, real inbox delivery of verification and password recovery, persisted ownership, session invalidation and successful sign-in after reset.
- Production dependency audit reported zero known vulnerabilities at the time of the run. This is not an independent security assessment.

## Résumé wording — adapt to your actual contribution

**DevConnect | Developer Collaboration Platform** — Node.js, Express, MongoDB, EJS, SSE, Playwright, GitHub Actions

- Explainable developer-to-project matching based on skill coverage, role preferences and weekly availability; deterministic scoring across up to 100 recent candidates.
- Permission-aware team recruitment, atomic last-slot approval, persistent real-time messaging via SSE refresh hints, and member-only Kanban workspaces.
- Revocable sessions, expiring single-use verification/recovery links, indexed cursor pagination, and an automated CI suite with 37 passing tests; deployed on Render with MongoDB Atlas and Brevo.

Use verbs such as “built,” “implemented,” or “developed” only for work you personally performed or can accurately describe. Be prepared to show the corresponding code and explain trade-offs rather than claiming ownership of all repository changes.

## Important limitations

The matching algorithm is a rule-based heuristic, not an ML model. The free hosting service may cold-start, and real-time event hints and request quotas run in a single process. The free-mail sending domain may be rewritten by Brevo; an authenticated custom sending domain is preferable for larger-scale deliverability. Older database records were not migrated. No real-user adoption, commercial SLA, production throughput, or independent security certification is asserted.
