# Optional Scrapbook Edge Functions

The current Next.js endpoints remain available. Merging this code changes no
production destinations. Deploy only to a project verified to use the same
Postgres database as the site. Review the secret and role changes with the owner
before activation. Never use a migration or admin connection for these handlers.

## Build and check

Run from the repo root with the locked dependencies installed.

```sh
bash scripts/edge/build.sh
deno run --no-config --node-modules-dir=none --allow-env --allow-read --allow-sys scripts/edge/check.mjs
```

The build writes two untracked modules to `build/supabase/functions`.
Deploy each directory under its own name with entrypoint `index.js`.
Set gateway JWT verification off for these two functions only. The five ingest
routes authenticate their own reporter tokens before reading request bodies.
The counter is public and checks browser origins. Rebuild and redeploy alongside
any upstream schema, store or ingest changes. The smoke test uses fake settings
and rejects requests before any database operations.

## Reporters

Use the transaction pooler with TLS. Set `SCRAPBOOK_INGEST_DB_URL` for an
ingestion-only role with the table permissions and row policies needed by the
enabled stores. Set dedicated `MACHINE_HEALTH_INGEST_SECRET` and
`PROXY_HEALTH_INGEST_SECRET` values for the reporters. Keep secrets out of
bundles, URLs and logs. Test each path against disposable data before cutover.

Replace the original origin and /api prefix with
`https://PROJECT.supabase.co/functions/v1/scrapbook-ingest`. Supported suffixes

- `/machine-health/ingest`
- `/machine-health/activity/ingest`
- `/machine-health/codex-usage/ingest`
- `/machine-health/agent-usage/ingest`
- `/proxy-health/ingest`

Install the updated activity collector alongside each resource reporter before
changing its configured URL. It derives the activity URL from the resource URL.
Change one device at a time. Verify a fresh status row, two distinct aggregate
minutes with no process rows, the X-Activity-Batch response, owner diagnostics
and the public projection. Restore the original URL and credential to roll back.
Avoid parallel writers and keep the old endpoints until all reporters switch.

## Scraplet

Provision a dedicated login named `scrapbook_counter` without table grants.
Run `scripts/edge/scraplet.sql` as the table owner after reviewing existing grants.
Set `SCRAPLET_DB_URL` to that login's pooled connection. Confirm that the login
can call the function and cannot query tables. Test GET, POST, rejected origins
and concurrent increments against a disposable counter. Set
`NEXT_PUBLIC_SCRAPLET_PROJECT_REF` to the project reference at site build time
only after the production HTTPS endpoint and both allowed origins are verified.
Unset it and rebuild to roll back. Never replay a POST on an ambiguous failure.

## Measurement

Run `node scripts/check-cpu-budget.mjs` against local production on port 3000
(or set PORT). This guards static rendering and idle requests. Track Vercel
Active CPU separately by route for equal traffic windows before and after
cutover, along with Supabase invocations, database connections and errors.

Run `node --experimental-strip-types scripts/check-chart-cpu.mjs` on Node 22
to compare the chart grouping helper with the original repeated scans. The
relative CPU check is local and independent of the Vercel measurements.
