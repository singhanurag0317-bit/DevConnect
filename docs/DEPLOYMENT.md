# Deployment and operations

This project is a Node/Express server with MongoDB and a server-sent events (SSE)
endpoint. Deploy it to a persistent web process, not a static-site host.

## Local reproducible installation

1. Install Docker with Compose, or Node 22 and MongoDB 7.
2. Copy .env.example to .env and generate a random JWT_SECRET of at least 32
   characters (for example, node -e "console.log(require('crypto').randomBytes(48).toString('hex'))").
3. Run docker compose up --build, or npm ci followed by npm start.
4. Open http://localhost:5000 and run npm run smoke. The Compose MongoDB port is
   not exposed on the host; its named volume is persistent. Do not use this
   unauthenticated local MongoDB configuration on a public network.

## Hosted deployment (Render + MongoDB Atlas)

The repository includes render.yaml for a single free Render Node web service.
This is a low-cost portfolio deployment, not a production uptime guarantee. The
free process can sleep or restart, and instant event delivery is single-instance.
If the service is scaled later, replace in-memory abuse limits and the event hub
with a shared provider.

1. Make a dedicated MongoDB Atlas database and database user scoped to the
   DevConnect database. Do not reuse MailPulse or any other project's database.
2. In Render, create a web service from this GitHub repo or apply render.yaml as
   a Blueprint. Choose the free instance if available. Set the Mongo connection
   URI as the secret MONGO_URI. Use the host's generated random JWT_SECRET.
3. Restrict the Atlas IP access list to the deployed service's documented
   outbound IP ranges (Render: service Connect > Outbound); do not open Atlas to
   the entire internet. The connection URI should include the dedicated database
   name and use TLS. No credentials should appear in GitHub, the README, logs or chat.
4. Set APP_ORIGIN to the exact public HTTPS URL if using a custom domain; on
   Render the application uses the platform's RENDER_EXTERNAL_URL by default.
   Verify origin checks, cookies and proxy topology before setting TRUST_PROXY_HOPS.
5. Configure transactional email using one HTTPS provider: Brevo
   (BREVO_API_KEY, BREVO_SENDER_EMAIL and optional BREVO_SENDER_NAME)
   or Resend (RESEND_API_KEY and MAIL_FROM). Use a verified sender and keep the
   provider key only in the host's secret manager. With Brevo, restrict the API
   key to transactional email, check delivery and free-tier limits, and prefer
   an authenticated sending domain for reliable delivery. Free-mail senders may
   be rewritten by the provider. Account emails contain single-use expiring
   links; treat provider logs and mail contents as sensitive and avoid marketing
   tracking or unnecessary content retention where the provider permits. SMTP
   is also supported on hosts that permit SMTP traffic; Render free web services
   block the standard SMTP ports. When several providers are configured, Resend
   is preferred to Brevo, then SMTP. Failed requests are not retried with a
   different provider. Test verification and password recovery using a consenting
   address before enabling REQUIRE_EMAIL_VERIFICATION=true. Email is disabled
   without a complete provider configuration.
6. Once a public URL is healthy, run SMOKE_URL=https://your-service npm run smoke,
   then create synthetic accounts via the UI, exercise matching, connections,
   a post, message exchange, accepted project membership and task movement.
   Delete or clearly label synthetic data.

## Live acceptance checkpoint

On 26 December 2026 the Render service running code `6981819` passed database readiness and live public matching checks. Brevo verification and reset emails arrived at a consenting test address. Verification persisted, the previous session was invalidated after reset, and sign-in with the reset credential succeeded. The production environment sets `REQUIRE_EMAIL_VERIFICATION=true`; the verified account could access its publishing form after the successful redeploy. The public matching preview is unauthenticated. The browser suite tests account POSTs with an origin-only referrer policy: full token-bearing URLs are not sent as Referer, and mismatching origins are still blocked.

Keep the default local/Blueprint verification flag false until a new environment's provider is configured and tested. Free hosting has cold starts; the existing hosted database is separate from the unrecovered legacy database. The provider may rewrite free-mail sender addresses. Do not rely on free-tier email delivery as a commercial service-level guarantee.

## Quality and maintenance

- PRs must pass dependency audits, database-independent tests and isolated
  MongoDB integration. The server establishes its schema indexes before listening.
- Backup database data before schema-changing releases; current schemas are additive.
- Review security advisories, slow queries, response errors, hosting quotas and
  rate-limit metrics. Treat public exposure as a separate acceptance gate.
- Readiness is available at /health. A healthy process does not prove all external
  services are functioning. SMTP/HTTPS email delivery requires its own test.
- Rotate a leaked secret immediately; JWT rotation invalidates all sessions.
- A free deployment is not a commercial SLA. Never publish private or real
  credentials in demo fixtures.

Provider references:
- https://render.com/docs/free
- https://render.com/docs/health-checks
- https://render.com/docs/outbound-ip-addresses
- https://www.mongodb.com/docs/atlas/connect-to-database-deployment/
- https://resend.com/features/email-api
- https://developers.brevo.com/reference/sendtransacemail
