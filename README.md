# Bunge Hub

Open-source web platform for exploring Kenya's parliamentary record. Every bill debated, every contribution made, every question raised in the 13th Parliament: structured, searchable, and openly available.

Built on top of [msingi](https://github.com/mwananchi-tech/msingi), the data engine (formerly odnelazm) that collects Hansard, member, bill, video and news data from Mzalendo, Parliament's official sources, YouTube and Kenyan news outlets into a PostgreSQL database. Bunge Hub is the read layer on top of that database: a React Router v7 SSR app that queries it and presents the data.

## Stack

- [React Router v7](https://reactrouter.com/): SSR, loaders, file-based routing
- [postgres.js](https://github.com/porsager/postgres): database queries
- [Tailwind CSS v4](https://tailwindcss.com/): styling
- [React Flow](https://reactflow.dev/): bill journey visualisation
- PostgreSQL: data store (populated by msingi-pipeline)

## Local development

### 1. Start PostgreSQL

```bash
docker compose up -d --wait postgres
export DATABASE_URL='postgres://msingi:msingi@localhost:5432/msingi'
```

### 2. Populate the database

Install the `msingi-pipeline` binary from the [msingi](https://github.com/mwananchi-tech/msingi) repository (the package is `msingi-ingest`):

```bash
cargo install --git https://github.com/mwananchi-tech/msingi msingi-ingest
```

Ingest the last two weeks of sittings, all current members, and their profile pages (photos, party, committees). It reads `DATABASE_URL` and takes about 10 minutes, most of it spent on member profiles:

```bash
# macOS
msingi-pipeline ingest --start-date $(date -v-14d +%Y-%m-%d) --import-profiles

# Linux
msingi-pipeline ingest --start-date $(date -d '14 days ago' +%Y-%m-%d) --import-profiles
```

See the [msingi-ingest README](https://github.com/mwananchi-tech/msingi/blob/main/crates/msingi-ingest/README.md) for the full reference, including the `enrich` subcommand for AI-generated summaries.

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment

```bash
cp .env.example .env
```

Set `DATABASE_URL` to your PostgreSQL connection string:

```
DATABASE_URL=postgres://msingi:msingi@localhost:5432/msingi
```

### 5. Run the dev server

```bash
npm run dev
```

The app will be available at `http://localhost:5173`.

## Data contract and cutover

Bunge Hub is the compatible read layer for msingi migrations `0015`-`0017`:

- Canonical links use stable UUID routes. Source links resolve through
  `sitting_sources` and their `data_sources.base_url`, falling back to the legacy
  canonical URL for rows without an alias.
- Sitting routes using a legacy URL suffix permanently redirect (`308`) to the
  canonical `/sittings/<uuid>` route when exactly one row matches. No match is a
  `404`; ambiguous aliases return `409` rather than redirecting incorrectly.
- Member profiles, speaker links, search results, and sitemap entries use the
  immutable `members.id` at `/members/<uuid>`. Legacy member slugs resolve from
  member URLs and source URL metadata, then redirect with `308` when unique;
  missing slugs return `404` and ambiguous slugs return `409`.
- Member images use a shared accessible avatar. A missing image renders an
  initial immediately, and a URL that fails in the browser is replaced by the
  same fallback without changing the server-rendered initial state. External
  profile links come from `member_sources` and `data_sources`, not canonical
  identity fields.
- Queries expose only active reconciled bill mentions, topics, and speaker
  projections. Inactive rows and their preserved AI summaries remain in the
  database for audit and recovery.
- Sitting pages continue to display preserved generated summaries while their
  stale metadata queues them for regeneration; ingestion does not blank summary
  content during cutover.

Deploy this compatible app before the reconciliation writer performs a real
ingest. The complete backup, migration, ingestion, verification, and rollback
procedure is in the
[msingi-ingest runbook](https://github.com/mwananchi-tech/msingi/blob/main/crates/msingi-ingest/README.md#canonical-data-migration-runbook).

## Other scripts

```bash
npm run build                   # production build
npm run preview                 # build, then serve it in workerd (Cloudflare's runtime) locally
npm run deploy                  # build and deploy to Cloudflare Workers (needs wrangler login)
npm run typecheck               # TypeScript type check
npm run lint                    # ESLint
npm run lint:fix                # ESLint with auto-fix
npm run format                  # Prettier check
npm run format:fix              # Prettier auto-format
npm run sync-types              # sync generated transcript types from msingi (make sync-types)
npm run sync-types:from-source  # regenerate them from msingi's Rust source (make sync-types-from-source)
```

## Hosting

Bunge Hub runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/). `wrangler.jsonc` configures the Worker and `workers/app.ts` is its entry point. Workers Builds deploys `main` to production on every push (build command `npm run build`, deploy command `npx wrangler deploy`). The Worker needs the secrets `DATABASE_URL`, `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

`npm run dev` and `npm run preview` also run the app in workerd, so local behaviour matches production.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [AI policy](AI_POLICY.md) first.

- [Open an issue](https://github.com/mwananchi-tech/bunge-hub/issues/new/choose)
- [View open issues](https://github.com/mwananchi-tech/bunge-hub/issues)

## License

Copyright (C) 2026 Mwananchi Tech. Bunge Hub is free software, licensed under the GNU Affero General Public License, version 3 or (at your option) any later version. See [LICENSE](LICENSE).
