# AGENTS.md

Guide for coding agents (and humans) working in this repository. It documents the development process: commands, architecture, the design system, data access rules, and where things live.

## What this repo is

Bunge Hub is the web app for Kenyan parliamentary transparency: sittings, members, bills, and topics from the Parliament of Kenya, served from a PostgreSQL database filled by the [msingi](https://github.com/mwananchi-tech/msingi) pipeline. Live at https://bunge-hub.mwananchi.tech.

## Repository map

```
app/
  app.css             Design tokens (Tailwind v4 @theme) and global styles
  root.tsx            Shell: Nav, NavigationProgress, theme bootstrap
  routes.ts           Flat route config (routes are NOT file-conventions)
  routes/             One file per route: home, members, bills, topics, sittings, search, about
  components/         App chrome and domain components (MemberAvatar, ModelBadge, Nav, SittingVideoPlayer...)
  components/ui/      Generic, data-agnostic primitives (Button, FilterSheet, InfoTooltip, MarkdownContent, Pagination, Section, StatTile, Stepper)
  lib/server/         Server-only code (every file is *.server.ts): db, request context, Redis cache, breadcrumbs
  lib/server/queries/*.server.ts   All database access, one module per domain
  lib/format.ts       Dates, counts and plurals, formatted the same on server and client (en-KE, Nairobi time)
  lib/route-params.ts Loader URL helpers: UUID check, page number, list page slicing
  lib/hooks/          Every custom React hook, one per file (use-scroll-lock.ts exports useScrollLock)
  lib/sitting-stats.ts      Sitting analytics (contributors, chairs, topic time) from raw_json
  lib/youtube.ts      YouTube URL helpers
  types/generated/    TypeScript transcript types, generated from msingi. Never hand-edit.
```

## Commands

| Command                                                          | Purpose                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                                    | Dev server with HMR, running in workerd (Cloudflare's runtime) through `@cloudflare/vite-plugin`                                                                                                                                                                            |
| `npm run lint` / `lint:fix`                                      | ESLint (includes React Compiler rules; refs during render and conditional hooks are errors)                                                                                                                                                                                 |
| `npm run format` / `format:fix`                                  | Prettier                                                                                                                                                                                                                                                                    |
| `npm run build`                                                  | Production build (CI uses a placeholder `DATABASE_URL`)                                                                                                                                                                                                                     |
| `npm run preview`                                                | Build, then serve the built Worker locally in workerd against `.env`'s database. The closest thing to production you can run; use it to check server changes and runtime dependency bumps                                                                                   |
| `npm run deploy`                                                 | Build and `wrangler deploy` by hand. Normally Workers Builds deploys `main`; needs `wrangler login`                                                                                                                                                                         |
| `npm run typecheck`                                              | Worker types (`wrangler types`, git-ignored `worker-configuration.d.ts`) + route typegen + tsc. CI does not run it, but it passes clean: keep it at zero errors                                                                                                             |
| `make sync-types` (`npm run sync-types`)                         | Sync `app/types/generated/` from msingi. Uses a sibling `../msingi` checkout when present, otherwise fetches the committed bindings from GitHub (any ref via `MSINGI_REF=`, also as an env var with npm: `MSINGI_REF=feat/x npm run sync-types`). No local msingi required. |
| `make sync-types-from-source` (`npm run sync-types:from-source`) | Regenerate the types from the msingi Rust source itself via `cargo install --git` (needs the Rust toolchain; first run compiles, then cached). Use for branches whose bindings are not committed, or to verify them.                                                        |

CI (`.github/workflows/ci.yml`) runs lint, format, and build on PRs into main. Cloudflare Workers Builds deploys every branch as a preview and main as production.

`.github/workflows/security.yml` checks every PR for security problems: dependency review (fails if the PR adds a package with a high or critical advisory), `npm audit --omit=dev --audit-level=high` (fails if any runtime dependency has one, old or new), and CodeQL on our own code. It also runs on main and every Monday, opening an issue when runtime dependencies fail. When it fails on a dependency, run `npm audit fix`; a pinned package such as `react-router` needs its version in `package.json` raised by hand.

`.github/workflows/readme-setup.yml` runs the README's local setup steps 1 and 2 verbatim (`scripts/check-readme-setup.sh` reads them out of `README.md`): start PostgreSQL, `cargo install` msingi, ingest two weeks of sittings, then assert the database has sittings and members. It scrapes mzalendo.com, so it never runs on PRs: only on the 8th and 22nd of each month at 06:00 UTC (opening an issue on failure) and by manual dispatch. Run it by hand (`gh workflow run readme-setup.yml`) after changing those steps. When you change those setup steps, keep them runnable on Linux and keep this check passing; `scripts/check-readme-setup.sh --print` shows what it will run.

## The stack and its rules

- **React Router 7, framework mode, SSR on.** Routes are declared in `app/routes.ts`, not by file convention. Each route file exports a `loader` (server), `meta`, and a default component. The `Route` types come from `./+types/<route>`; run `npx react-router typegen` after adding a route.
- **Data lives in server loaders only.** No client data library (no react-query, no SWR). The one client-side fetch in the app is the command palette's `/search` call. If a page needs data, put it in the loader; the component reads `loaderData`.
- **It runs on Cloudflare Workers** (`wrangler.jsonc`, entry `workers/app.ts`, built by `@cloudflare/vite-plugin`, so `npm run dev` runs in workerd too). A Worker can't reuse a socket across requests, so `workers/app.ts` opens a Postgres client per request and closes it once the page has streamed; `db` (`lib/server/db.server.ts`) forwards to it through `lib/server/request-context.server.ts`. Never hold a connection or other I/O object in module scope. Server code renders with web streams (`renderToReadableStream`); Node-only APIs need the `nodejs_compat` flag and may be missing.
- **All database access goes through `app/lib/server/queries/*.server.ts`** as postgres.js tagged-template SQL. Column names arrive camelCase (`transform: postgres.camel`), and the transform is deep: JSONB keys inside `raw_json` are camelCase too. Never query the database from a component; add or extend a query module.
- **Server-only code lives in `app/lib/server/`**, and every file there keeps the `.server.ts` suffix, which makes React Router refuse to bundle it for the browser. Database queries go in `server/queries/`, one module per domain.
- **A list query and its count share one filter function** (`memberFilters`, `billFilters`, `topicFilters`, `sittingFilters`), so a filter added to the list can't be missed in the count. List queries fetch `limit + 1` rows; the loader reads `?page=` with `pageParam` and slices with `listPage` (`lib/route-params.ts`).
- **Detail loaders check the id with `isUuid` before querying** and throw a 404 when it fails. Postgres rejects a malformed uuid with an error, which would otherwise be a 500.
- **Format dates, counts and plurals with `lib/format.ts`** (`formatDate(date, "short" | "long" | "full" | "month")`, `formatCount`, `plural`), never a bare `toLocaleString()` or `toLocaleDateString()`. The Worker renders in en-US and UTC and the browser in the reader's locale and time zone, so unpinned formats print different text on each side and break hydration.
- **The transcript types are generated.** `app/types/generated/` is produced by msingi's Rust structs (source of truth) via `make sync-types`. Hand-editing is never correct. If the shape is wrong, fix the struct in msingi and sync.
- **URL state is the house pattern for tabs and filters** (`?tab=`, `?from=`); components read it in the loader, not through client state. Hash anchors (`#subsection-slug` from `subsectionId()`) open the target subsection.
- **`raw_json` is the sitting's full transcript** (`sittings.raw_json`, typed by the generated `HansardSitting`). It holds sections, subsections, and contributions; all transcript-page analytics come from it via `lib/sitting-stats.ts`.
- **Reads are cached in two layers, sized to how often msingi writes.** Cloudflare's edge cache holds whole pages for the live domain (`EDGE_TTL` in `lib/edge-cache.ts`, applied in `entry.server.tsx` and stored by `workers/app.ts`: 30 min for lists, 6 h for detail pages, a day for the sitemap). A route sets its own time with the `X-Edge-Cache-TTL` header. Behind it, queries that cost the database real time (aggregations such as the bill journey, member lists and activity, committees, search, the home-page stats) go through `cached()` (`lib/server/cache.server.ts`, Upstash Redis, used only on the live domain: `workers/app.ts` turns it on per request, so previews never write to it) with a TTL tier: `list` 1 h, `detail` 6 h, `stable` 24 h. Quick indexed lookups (a few ms) go straight to Postgres: a Redis round trip costs bandwidth and saves the database nothing. msingi writes only on schedules (news every 3 h, summaries daily, stages and sittings twice a week), so nothing needs fresher data than that. Only sittings from the last 30 days go into Redis: a sitting row carries the whole transcript, and the free plan's 500 MB a month of bandwidth is the cache's real limit. Wrap a new query in `cached()` only if it is slow or aggregates over large tables, with the slowest tier its data allows; never cache columns the page does not render; bump `CACHE_VERSION` when a cached query's result shape changes.

## UI style guide

### Colour and theming

Tokens are CSS custom properties on `@theme static` in `app.css`, so every colour is also a Tailwind utility: `text-muted`, `bg-surface`, `border-border`, `text-accent`, `bg-accent-subtle`, and so on.

- **bg** is the page, **surface** is a raised card or inset, **border** is a hairline, **muted** is secondary text, **accent** (the parliamentary red) is the single interactive brand colour, **secondary** (the gold family, darkened for contrast) marks bills, the Senate, and a member's facts (the Profile summary frame), **green** is the Woman Rep seat, and done or good in the Stepper.
- Prefer the semantic utilities (`text-muted`) over raw values, and the derived roles (`bg-accent-subtle`) over mixing your own opacities. They follow light/dark automatically.
- The `.dark` override swaps the palette; the toggle lives in the Nav (`ThemeToggle`, bootstrapped in `root.tsx` via `lib/theme.ts`). Components never know the theme; they only use roles.
- Focus is global: `:focus-visible` uses the accent ring. Never remove it; do not build per-component focus styles.
- Older code touches `var(--color-*)` through inline `style` props. That predates the utility mapping; new code uses the utilities. Migrate inline styles to utilities when a file is already being edited, but do not churn untouched files.

### Typography

- `font-serif` is Newsreader, for headings and display numbers (`font-serif text-3xl` on page titles, `text-xl` on section headers). Body text is Inter, the default.
- Numbers that align matter: `tabular-nums` on counts, timestamps, and stats.
- Uppercase `tracking-widest text-xs text-muted` is the eyebrow/label pattern (see "Session Summary", "Full transcript"). Inside a gold frame, and on the labels that group a section's content (Education, Career), the eyebrow uses `text-secondary`.

### Spacing and grouping

Spacing is on the 8px grid: every margin, padding and gap is 4, 8, 12, 16, 24, 32, 48 or 64px (Tailwind `1, 2, 3, 4, 6, 8, 12, 16`). Space does the grouping; lines don't.

- **Between sections: 48px (`mt-12`), no divider line.** A section is a `font-serif text-xl` heading, an optional one-line intro 4px under it (`mb-1`), then its content 16px under that (`mb-4`). See the Members page and the member profile.
- **Between groups inside a section: 24px (`mt-6`).** A group is an eyebrow label, its content 8px under it (`mt-2`). Example: Education and Career under About. Groups sit closer than sections, so the eye reads them as parts of one thing.
- **Between rows of a list: 8px of space, or a hairline (`divide-y divide-border`) when the rows are dense links.** Never a line under the last row, and never a line next to a section break.

### Frames

A frame is a filled box that sets a group apart: `rounded` (4px), `p-4`, a fill colour, **no outline**. The fill already makes the edge, and an outline on top is one line too many.

- `bg-secondary-subtle`: a member's official facts (the Profile summary).
- `bg-surface`: a neutral inset when the content has no special meaning.
- One frame per group. Don't nest frames, and don't put a frame inside a bordered card.
- Chips and buttons keep their thin outline: that marks them as things you can click, not as frames.

### Components and layout

- **`Button` is the one way to render an action**: `variant="filled"` for the single primary action per group, `"outlined"` for secondary actions and external links, `"text"` for quiet inline actions. Sizes: `sm` (28px) on detail pages and dense rows, `md` (32px) on toolbars. For navigation that should look like a button use `ButtonLink`; for an external `<a>` styled as a button, `buttonClasses({ variant, size })`. Never hand-roll padding/border/hover styles for something Button already covers.
- Pages sit in `page-frame` and a `max-w-4xl` column for reading layouts; grids (`sm:grid-cols-2`, `lg:` breakpoints) for cards and stats. Mobile-first: the home page is deliberately phone-first, one section per row; keep that bias.
- **`Section`** is a titled part of a page: it sets the heading, the 48px above it and the gaps inside. Use it instead of writing those classes by hand.
- **`Stepper`** shows where something has got to in a process. It comes from the Msingi design system: only its `colours` differ here. Bills use it through `BillStepper`, which builds the steps from the tracker's `stage_history`.
- **`ModelBadge`** marks AI-generated content with the model that produced it. Anything rendering a `generated_summary` or `summary_model` value carries one.
- **Custom hooks live in `app/lib/hooks/`**, one hook per file, named after it in kebab case (`useScrollLock` in `use-scroll-lock.ts`). Never define a reusable hook inside a component or another lib module; if a component needs a new hook, add a file there. Every dialog calls `useScrollLock` so the page behind it cannot scroll.
- **`MemberAvatar`** is the only avatar renderer: it takes `name` and optional `src` and falls back to a serif initial; never write your own fallback.
- The **CommandPalette** (`Ctrl/Cmd+K`) is the only overlay pattern in the codebase; if a new overlay is genuinely needed, follow its backdrop/escape/focus conventions. There is no drawer pattern.
- **The sitting video layer**: `SittingVideoPlayer` owns the YouTube IFrame API (seek, playhead poll, `?t=` deep links). Timestamp chips on section headers come from `sitting_section_timestamps` (filled by msingi); a section without a timestamp shows no chip, never a wrong jump. `NoVideoThumbnail` is the placeholder when a sitting has no stream.

### Discoverability (search engines and AI assistants)

- `public/llms.txt`, the About page's "How to follow Kenya's Parliament" section and `lib/structured-data.ts` (schema.org JSON-LD in every page's head) describe what Bunge Hub does and that Mwananchi Tech makes it. When a feature is added or removed, update them in the same PR.
- `public/robots.txt` blocks only AI _training_ crawlers. Don't add AI _search_ crawlers (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot) or `Google-Extended`: blocking them keeps Bunge Hub out of AI answers.

### Copy and voice

Short, direct, human. Kenya-first framing for a Kenyan audience ("MPs", "Senate", "National Assembly"). No marketing tone, no filler. Buttons say what they do ("Jump to 2:14:31", "Download PDF"); empty states are honest ("No video yet.").

## Data conventions

- The database is shared with msingi (migrations live there, not here). Schema questions go to that repo.
- AI summaries carry lifecycle columns (`*_generated_at`, `*_stale_at`) and a model name; render the model with `ModelBadge` and trust the pipeline to refresh stale text.
- The sitting route is UUID-based (`/sittings/:id`) with 308 redirects from legacy slug URLs; member and bill routes are UUID too. `resolveLegacySittingSuffix` in the queries module handles old mzalendo-style URLs.

## Commits, PRs, CI

- **Contribution workflow is in [CONTRIBUTING.md](CONTRIBUTING.md); AI use follows [AI_POLICY.md](AI_POLICY.md)**: a person owns every change, no AI `Co-authored-by` lines (CI rejects them), and destructive or shared actions need a maintainer's explicit approval each time.
- Conventional commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`); merged PRs append the number. Work lands through PRs into `main` (squash-merged).
- Before pushing: `npm run lint`, `npm run format`, `npm run build` (with the placeholder `DATABASE_URL` CI uses). All three must pass; CI runs exactly these.
- CI only builds, so it misses errors thrown while a page renders (a `react`/`react-dom` version mismatch once took every page down with a passing CI). For changes to server code, `workers/`, `wrangler.jsonc` or runtime dependencies, also run `npm run preview` and load a few pages. Each PR also gets a Workers Builds preview (the "Workers Builds: bunge-hub" check links to it), which runs against the production database without the Redis or edge cache.
- PR and issue text is plain technical writing for the whole team: state what changed and why in direct sentences, skip marketing tone and filler phrases, and prefer bullets for lists of changes or options. Keep the first paragraph a summary a reviewer can act on.
- Never edit `app/types/generated/` by hand; run `make sync-types` and commit the diff. When msingi struct changes land, this repo needs a follow-up sync PR.

## Use a git worktree for each task

Coding agents (and people running several things at once) should work in a [git worktree](https://git-scm.com/docs/git-worktree), not in the main checkout. Give each task its own worktree and branch:

```bash
git fetch origin
git worktree add ../bunge-hub-<topic> -b <type>/<topic> origin/main   # e.g. ../bunge-hub-party-search, feat/party-search
cd ../bunge-hub-<topic>
cp ../bunge-hub/.env .env && npm install
# … work, lint, format, build, push, open the PR …
cd ../bunge-hub && git worktree remove ../bunge-hub-<topic>
```

- **Why.** Two agents in one checkout switch branches under each other and mix up uncommitted changes. A worktree keeps each task's branch, files and `node_modules` apart, and the main checkout stays on `main`.
- **Put worktrees next to the main checkouts**, in the same parent folder as `bunge-hub` and `msingi`, so `make sync-types` still finds `../msingi`.
- **A worktree starts without `.env` or `node_modules`**: copy `.env` from the main checkout (it is git-ignored, never commit it) and run `npm install`. Run one `npm run dev` per worktree, on its own port (`npm run dev -- --port 5174`).
- **The local database is shared.** Every worktree reads the same PostgreSQL from `compose.yml`; start it once from any of them.
- **Clean up** with `git worktree remove` once the PR is merged, and `git worktree prune` for any left behind.

## Working with the sibling repo

msingi (the Rust pipeline that fills this database) is expected as a sibling checkout at `../msingi` for `make sync-types`, but nothing else depends on it. The contract between the repos is:

- the generated transcript types in `app/types/generated/` (re-sync after struct changes),
- the shared PostgreSQL schema (msingi owns migrations),
- the `sitting_section_timestamps` and `sitting_captions` tables its youtube enrichment fills.
