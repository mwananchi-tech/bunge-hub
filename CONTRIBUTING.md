# Contributing to Bunge Hub

Thanks for helping make Kenya's Parliament easier to follow. This guide covers how to get set up, how changes land, and what a good PR looks like. The deeper reference is [AGENTS.md](AGENTS.md), which documents the stack, data access rules and the UI style guide in detail.

If you use AI tools or coding agents, read the [AI policy](AI_POLICY.md) before you start. It applies to every contribution.

## Before you start

- **Learn the code you are changing.** Read [AGENTS.md](AGENTS.md) and the routes, components and query modules around your change. Follow the patterns already in the codebase rather than adding a second way of doing the same thing.
- **Open an issue first for anything bigger than a small fix**: a new page, a new data source, a design change. Agreeing on the approach first saves a rewrite.
- **Data changes start in msingi.** Bunge Hub only reads the database. New tables, columns and enrichment come from [msingi](https://github.com/mwananchi-tech/msingi), which owns the schema.
- **Using AI tools?** Follow [AI_POLICY.md](AI_POLICY.md). In short: you own and understand every line you submit, you mention substantial AI work in the PR, and commits carry no AI co-author lines.

## Setup

Follow [Local development](README.md#local-development) in the README: start PostgreSQL with Docker, fill it with msingi, copy `.env.example` to `.env`, then `npm install` and `npm run dev`.

## Making a change

1. Branch from `main` with a short descriptive name (`fix/…`, `feat/…`, `docs/…`). Coding agents should do this in a git worktree of their own, next to the main checkout; see [Use a git worktree for each task](AGENTS.md#use-a-git-worktree-for-each-task).
2. Keep the change focused. One concern per PR is easier to review and to revert.
3. Follow the house rules in [AGENTS.md](AGENTS.md):
   - data comes from route loaders, and database access lives only in `app/lib/server/queries/*.server.ts`, behind the cache;
   - tabs and filters live in the URL;
   - use the design tokens and shared components (`Button`, `ModelBadge`, `MemberAvatar`) rather than one-off styles;
   - never hand-edit `app/types/generated/`; run `make sync-types`;
   - anything AI-generated carries its model label.
4. Check the change in the browser, in light and dark mode and at phone width.
5. If a feature changes what visitors see or where data comes from, update the [about page](app/content/about.md).
6. Run `npm run lint`, `npm run format` and `npm run build` before pushing.
7. If an AI tool or agent helped, check the change against [AI_POLICY.md](AI_POLICY.md) before you open the PR.

## Commits and pull requests

- Use [conventional commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `ci:`.
- Write the PR description for the reviewer: what changed and why in the first paragraph, then the details, then how you tested it. Add a screenshot for visible changes. Say plainly what you did not test.
- CI must pass: lint, format, build, and a check that rejects AI co-author lines. Cloudflare Workers Builds builds a preview of every PR.
- PRs are squash-merged by a maintainer, and merging to `main` deploys to production. Dependabot handles dependency bumps, so please do not open manual version bumps.

## Data and secrets

- Never commit secrets or `.env` files.
- The production database and cache are maintainer-only. Develop against your local database.

## Reporting problems

[Open an issue](https://github.com/mwananchi-tech/bunge-hub/issues/new/choose) and pick the template that fits:

- **Bug report:** something on the site is broken.
- **Feature request:** something new, or a better way to do something.
- **Content or AI issue:** information is wrong or missing, or an AI summary or news link is inaccurate.

Security issues: please do not open a public issue. Contact a maintainer privately instead.

## Licence

By contributing you agree that your contributions are licensed under the [AGPL-3.0](LICENSE).
