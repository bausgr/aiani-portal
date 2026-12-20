# Deploying the Aiani portal

Names only: no value of any variable is written in this repository. Chris adds values in the Vercel dashboard (as sensitive variables) or in his own shell for one command.

## How it is deployed

- Deploys happen through Git only. A push to a branch creates a **Preview**; a merge of a pull request into `main` releases to **Production**. Nothing is deployed from the command line.
- Node.js is pinned to `22.x` (`engines` in `package.json` and `.nvmrc`).
- The build runs `nuxt build`. `postinstall` runs `nuxt prepare && prisma generate`. **No build step runs a migration.**
- Functions are stateless. The rate limiter keeps its counts in memory per instance (an accepted risk, no Redis), so limits are per instance, not global.

## Two environments, separate everything

| | Preview | Production |
|---|---|---|
| Database | its own Prisma Postgres database | its own Prisma Postgres database |
| Blob store | its own store | its own store |
| Variables | set for "Preview" only | set for "Production" only |

Never point Preview at the Production database or store, and never reuse a token between them.

## Variables (set in the Vercel dashboard, once per environment)

| Name | What | Notes |
|---|---|---|
| `DATABASE_URL` | pooled connection string | used at runtime |
| `DIRECT_URL` | direct (non-pooled) connection string | used by `prisma migrate` and the scripts, run from Chris's PC |
| `BLOB_READ_WRITE_TOKEN` | read-write token of that environment's Blob store | sensitive; also decides which photo addresses count as the site's own |
| `JWT_SECRET` | at least 32 random characters | sensitive; different in Preview and Production |
| `SITE_URL` | public address of the site | must start with `https://`, no trailing slash. Without it production pages have no canonical or hreflang links, `/sitemap.xml` answers 503 and `robots.txt` has no Sitemap line. It is not a secret |

`.env.example` lists the same names. Never put a secret in `NUXT_PUBLIC_*`, `VITE_*` or `runtimeConfig.public`.

## Who runs what

| Step | Who | Command or place |
|---|---|---|
| Create the Preview and Production databases and Blob stores, connect them to the project | Chris | Vercel dashboard |
| Add the variables above | Chris | Vercel dashboard |
| Apply the database schema | Chris | `npx prisma migrate deploy` from his PC, with `DIRECT_URL` of that environment set for this one command |
| Create the admin account | Chris | `npm run create-admin` with `ADMIN_EMAIL` and `ADMIN_PASSWORD` set for this one command (at least 12 characters) |
| Migrate the old content | Chris | see "Content migration" below |
| Open the pull request, merge it | Chris (Claude prepares it) | GitHub |
| Check the Preview | Chris | the Preview address of the pull request |

Claude never runs `vercel` commands, never pulls environment variables and never sees the values.

## Order of the first release

1. Create the **Preview** database and Blob store; add the Preview variables.
2. Push the feature branch. Vercel builds a Preview (the first deploy may show errors until the schema exists).
3. Migrate the Preview database: `npx prisma migrate deploy` (with the Preview `DIRECT_URL`).
4. Create the admin account in the Preview database.
5. Migrate the content into Preview (dry run first, then the real run).
6. Check the Preview (list below).
7. Create the **Production** database and Blob store; add the Production variables.
8. Migrate the Production database (`prisma migrate deploy`), create the admin account, run the content migration with `--i-am-sure` if the database address contains the word "production".
9. Open the pull request to `main`; after Chris has checked the Preview and approves, merge. Vercel releases to Production.
10. Check Production the same way.

After a later schema change, Preview builds do not migrate: Chris runs `prisma migrate deploy` against the Preview database himself, and against Production before merging.

## Content migration

The script reads the legacy dump and photo folders from Chris's PC. The dry run touches no database and no Blob store and writes `migration-report.md` (git-ignored).

```powershell
npm run migrate -- "C:/Claude Code/Aiani/aiani.sql" "C:/Claude Code/Aiani/content by Vangelis/photo 800X600" "C:/Claude Code/Aiani/joomla/images/stories/easygallery" --dry-run
```

For the real run, set `DIRECT_URL` (or `DATABASE_URL`) and `BLOB_READ_WRITE_TOKEN` of the target environment in the shell, then run the same command without `--dry-run`. It refuses to run when the database already has areas, uploads all photos first, writes the rows in one transaction, and removes the uploaded files again if anything fails. Places without a photo are published too and show a "no photos yet" caption; add a photo in the admin when you have one.

## What to check on a Preview or Production release

- Home shows five panels, Aiani first; the Greek and English pages open and the language switch stays on the same page.
- A photo opens in the pop-up, Escape closes it.
- Search finds a place by a word of its text (try `ΣΕΡΒΙΩΝ`).
- Sign in at `/admin/login`, create a test place, upload a photo (the first real upload to Blob), see it on the public page, then delete the test place.
- `/sitemap.xml` lists the pages and `/robots.txt` names the sitemap and disallows `/admin` and `/api`.
- Admin pages are not indexed (`X-Robots-Tag: noindex`).

## Running the tests

- `npm test` (unit and integration) needs the disposable test database from `.env.test` (git-ignored). If every integration test fails with an empty Prisma error, start it with `npx prisma dev start aiani-test`.
- `npm run build`, then `npm run test:e2e` runs the Playwright tests against the production build on port 3100 and the same test database. They reset and re-seed it first, answer photos and the Blob upload API locally, and never reach a real store. Chromium must be installed (`npx playwright install chromium`).

## Settlements of the Aiani places

Places have an optional settlement (village), for example Χρώμιο, shown on the cards and as a filter on an area page when the area uses two or more. The content migration does not set it; the backfill does, from the spreadsheet export `partal_aianis.csv`. It matches places by area slug and place slug, leaves places that already have a different settlement alone, and is safe to run twice. Run it once per database after `prisma migrate deploy` and the content migration, first with `--dry-run`:

```powershell
npx tsx --env-file=.env scripts/migrate/backfill-localities.ts "C:/Claude Code/Aiani/aiani.sql" "C:/Claude Code/Aiani/backups/partal_aianis.csv" --dry-run
```

For Preview or Production, set that environment's `DIRECT_URL` in the shell for the one command instead of `--env-file`, and add `--i-am-sure` when the address contains the word "production".

## Descriptions and photos added after the first migration

Two more backfills bring a database that was migrated earlier up to date. A fresh migration already includes both, so they are only for existing databases. Both support `--dry-run`, are safe to run twice, and use the same `DIRECT_URL` and `--i-am-sure` rules as above.

- `backfill-texts.ts` fills the description (Greek and English) of places whose Greek description is empty, from the spreadsheet export. It never overwrites existing text, and it lists categories whose rows carry different texts or no text at all.
- `backfill-place-photos.ts` adds the photos matched to places by hand (`EXTRA_PLACE_PHOTOS` in `scripts/migrate/plan.ts`). With `BLOB_READ_WRITE_TOKEN` set they go to Vercel Blob; without it (local use only) they are stored inside the database.

```powershell
npx tsx --env-file=.env scripts/migrate/backfill-texts.ts "C:/Claude Code/Aiani/aiani.sql" "C:/Claude Code/Aiani/backups/partal_aianis_new.csv" --dry-run
npx tsx --env-file=.env scripts/migrate/backfill-place-photos.ts "C:/Claude Code/Aiani/aiani.sql" "C:/Claude Code/Aiani/content by Vangelis/photo 800X600" "C:/Claude Code/Aiani/joomla/images/stories/easygallery" --dry-run
```
