# Deploying the API on Render (always-on service) — and keeping its schema with its code

Render runs this NestJS application as one always-on service: `node dist/main.js`, the same Express instance
`configureApp` builds for `npm run start`. No serverless entry, no `api/index.mjs`, no `vercel.json` is involved —
see [deployment-vercel.md](deployment-vercel.md) for the function host. The difference that matters is that the
process does not go away between requests, so the job poller can live inside it.

**Nothing here is applied for you.** The Render service, its environment, its database and every migration are the
owner's action; the code, the scripts and the checks are in this repository. Never point a deployed service at a
database you do not intend to write to, and never run `prisma migrate reset`, `prisma migrate dev` or `prisma db
push` against a database that holds real rows — `db push` aligns a schema by dropping what it no longer recognises
and `reset` drops everything.

## Service settings

| Setting | Value | Why |
|---|---|---|
| Runtime | Node 24 | `engines.node` is `>=24.15.0`; pick the nearest Render offers |
| Build command | `npm ci && npm run build` | `npm ci` runs `prisma generate` through its `postinstall`, so the generated client is built on the CI machine and never committed |
| Start command | `node dist/main.js` | `dist/` is the compiled app; `PORT` comes from the host |
| Health check path | `/api/v1/health` | answers without a database, so a failing deploy shows as unhealthy rather than as a blank page |
| Region | the one nearest the database | every route opens at least one transaction; cross-region latency is paid on every request |

## Environment variables

`prisma.config.ts` reads **`DIRECT_URL`**, so every Prisma CLI command — `db:status`, `db:migrate:deploy`,
`seed:dev`, `frameworks:load`, `db:apply-runtime-role` — uses the direct URL and the application itself uses the
pooled `DATABASE_URL`. [../scripts/db-apply-sql.mjs](../scripts/db-apply-sql.mjs) refuses a host that contains
`-pooler`, and Render's pooled URL is the one on port `6543` (or with `-pooler` in the host), so the two URLs are
genuinely different strings here and a mistake fails loudly rather than silently.

| Key | On Render |
|---|---|
| `NODE_ENV` | `production` — `validateEnv` then refuses `STORAGE_DRIVER=local` and defaults `COOKIE_SECURE` to true |
| `DATABASE_URL` | the pooled URL the app queries |
| `DIRECT_URL` | the non-pooled URL, only for the CLI. Render labels its URLs *Internal* (reaches the database from inside the platform only, which is what the shell and a pre-deploy step need) and *External*, and offers a separate **pooled** connection string for PgBouncer on port `6543`; `DIRECT_URL` takes whichever of the first two is **not** the pooled one, and the console is the authority on which is which |
| `CORS_ORIGINS` | the web app's exact origin, comma-separated. Wildcards are rejected on purpose (`parseCorsOrigins`), because the API sends credentials |
| `TRUST_PROXY` | `1` — Render terminates TLS, and without this the secure cookie and the client IP are wrong |
| `COOKIE_SECURE` | leave unset in production (it defaults to true) |
| `STORAGE_DRIVER` | `s3`, with `STORAGE_S3_ENDPOINT` / `REGION` / `BUCKET` / both key values. Render's disk is ephemeral: an instance restart discards uploaded evidence and generated PDFs (ADR-0007) |
| `JOBS_RUNNER` | **`inproc`** — the enum value is `inproc`, not `in-process`. Production defaults to `external`, which means nothing drains the queue unless something calls the tick; on an always-on host the in-process poller is the point of choosing this host |
| `EVIDENCE_MAX_BYTES` | the ceiling this deployment states on `GET /api/v1/meta`; a client may never quote its own number |
| `MAIL_*` | a real transport; `file` writes `.eml` locally and delivers nothing |
| `JWT_ACCESS_SECRET`, `ORGANISATIONS_SELF_SERVE`, `THROTTLE_ENABLED`, `LOG_LEVEL` | as in [.env.example](../.env.example) |

## When the pages 500 while the user is signed in, it is the schema

A signed-in browser that gets `500 INTERNAL_ERROR` from read-only routes is not an authorisation problem and not a
route bug. The log says so in its own words:

```
Invalid `prisma.governanceArea.findMany()` invocation:
The column `governance_areas.category` does not exist in the current database.
[code=P2022 … originalCode":"42703","kind":"ColumnNotFound"]
```

`P2022` / `42703` means **the deployed code is ahead of the deployed database**: the compiled app selects columns
the migrations that own them never reached this database. The route code is correct; read the column name, find the
migration that adds it, apply that migration. This is what happened on 2026-10-22:

| Missing column or table | Owned by | Routes that fail until it exists |
|---|---|---|
| `breaches.notification_state` | `20261017180000_phase7_incidents_rights` | `…/breaches/summary` (Breach Registry, dashboard breach tile) |
| `classification_levels.tier` | `20261020120000_classification_tier_and_posture` | every `…/classification-levels` route, including `/summary` |
| `governance_areas.category`, table `area_framework_notes` | `20261021120000_compliance_mapping_sheet` | `…/compliance-mappings/matrix`, `…/governance-areas` (list, create, PATCH, the sheet delete) |
| the `reports` columns a queued document needs | `20261019120000_phase9a_report_generation` | `POST …/reports/consolidated-dpo` and its polling |

Note that the *table* was found and only the *column* is missing. A database that Prisma migrated has both; a
database that was created with `prisma db push` from an older schema snapshot has the tables of that snapshot and
nothing since. That tells you which branch to take below.

## Applying the pending migrations (a Render shell)

1. **Service → Shell.** The environment variables are already set there, so nothing has to be typed and no
   connection string has to leave the platform.
2. **Take a way back first.** Render snapshots the volume, and `pg_dump` of this one database is cheap; know the
   restore path before any DDL, because a migration that has been applied is not undone by redeploying the code.
3. **Read the truth first:** `npm run db:status`. Its answer decides the branch, and it is the only command that
   says what this database believes about itself.
4. **Branch A — clean history, migrations pending** (`db:status` lists the four names above as not yet applied):
   `npm run db:migrate:deploy`, then step 7.
5. **Branch B — drift** (`db:status` claims "up to date" while a column is missing, or `migrate deploy` refuses
   because a table, enum or index already exists): the database was built by `db push` and its history is
   unreliable. Check, per migration, that its objects really are present before claiming anything — `resolve`
   writes history without touching data, so a wrong claim hides a genuine gap:

   ```sql
   select table_name, column_name
     from information_schema.columns
    where (table_name = 'breaches'              and column_name = 'notification_state')
       or (table_name = 'classification_levels' and column_name = 'tier')
       or (table_name = 'governance_areas'      and column_name = 'category');
   select to_regclass('public.area_framework_notes') as area_framework_notes;
   select migration_name, finished_at from _prisma_migrations order by migration_name;
   ```

   For each migration whose objects are all there, mark it applied without running it:
   `npx prisma migrate resolve --applied 20261017180000_phase7_incidents_rights` (and likewise for the others).
   Then `npm run db:migrate:deploy` applies only what is genuinely missing — which is the whole point: the additive
   part lands, the part that already exists is not re-run, and no row is touched.

   If the last query above errors because `_prisma_migrations` does not exist, this database has **no** history, and
   `resolve` has nothing to write into. Stop there rather than improvising: applying the remaining migrations' SQL by
   hand, or letting `migrate deploy` create the table and then fail half-way through objects that already exist, both
   leave a database whose state no file in this repository describes. The clean path in that case is a fresh database
   built by `db:migrate:deploy` from the migrations, restored from a dump, with the owner's explicit approval — not a
   repair applied to the live one.
6. If in doubt about which objects a migration creates, read it: every file is under
   [../prisma/migrations](../prisma/migrations). They are additive and nullable by design — no backfill, no drop —
   which is why an old build keeps running against a new schema and a redeploy of the previous commit is a safe
   rollback.
7. **Re-apply the runtime role after any DDL:** `npm run db:apply-runtime-role`. This is not optional tidy-up: the
   file's `GRANT … ON ALL TABLES IN SCHEMA public` only reaches tables that exist while it runs, so a migration that
   adds one — `area_framework_notes`, in this case — leaves `fca_app` with no privilege on it and the route that
   first selects it fails with a permission error instead of a missing column. The file is the grants and the
   append-only `REVOKE`s plus `ALTER ROLE fca_app SET timezone = 'UTC'`; the RLS policies and the
   `fca_enable_tenant_rls` helper are the migrations' (that is why a new tenant table calls the helper in its own
   SQL). It is idempotent, and it runs as the owner over `DIRECT_URL`, which is the one host that holds the
   advisory lock without sharing it ([neon-setup.md](neon-setup.md) section 6). Verify the role and that it is *not*
   a bypass role:

   ```sql
   select rolname, rolbypassrls from pg_roles where rolname in ('fca_app', current_role);
   ```

   If `current_role` shows `rolbypassrls = true`, the app is connecting as an owner and the row-level-security
   policies are not exercised at all — the dev database is in exactly that state, and it is a deployment decision,
   not a code one (see [neon-setup.md](neon-setup.md) section 4, which requires a `fca_app` without `BYPASSRLS`).
8. **Prove it from outside:** `GET /api/v1/health` and `GET /api/v1/meta` from the browser, then sign in and reload
   Data Classification, Compliance Mapping, Breach Registry and Reports. An untouched register should now render as
   empty, not as an error.

## Keeping the schema with the code

Once the history is clean, put the DDL in the deploy itself: **Settings → Build & Deployment → Pre-Deploy Command**
= `npm run db:migrate:deploy`. Render runs it against the service environment before the new version starts, so a
build that ships a column can no longer land on a database that lacks one — which is the entire failure above.

Do not enable it before Branch B is resolved, or every deploy fails on the same drift. Do not use it to run the
runtime-role SQL: that file needs the direct host and is a shell step. The alternative Render offers is a separate
**Job** service for DDL, which keeps the web service's start fast and makes the migration an explicit, separately
logged step.

## Why a refresh still signs you out here (decided 2026-10-22)

The web app and this API sit on different registrable domains (`*.vercel.app` and `*.onrender.com`). The refresh
cookie is `SameSite=Lax` ([../src/auth/refresh-cookie.ts](../src/auth/refresh-cookie.ts)), and a Lax cookie is not
sent on a cross-site `fetch`, so `POST /api/v1/auth/refresh` answers `401 UNAUTHENTICATED` "No refresh token" on
every page load and the frontend's `bootstrapSession` signs the session out — the access token lives only in memory,
so a reload needs a fresh sign-in. **Sign-in itself works**, because `CORS_ORIGINS` names the exact origin and the
browser allows the credentialed call; Safari and Firefox may allow less, not more.

This is the owner's chosen trade-off, and it needs no code change. If silent re-authentication ever matters the fix
is DNS, not this repository: `app.<domain>` for the web and `api.<domain>` for the API, one registrable domain, at
which point the cookie is first-party and reloads keep the session
([integration.md](integration.md)). Until then, a `401` from `/auth/refresh` in the logs is this deployment's shape,
not a regression, and it is never the cause of a `500`.
