# Aiani portal

Bilingual (Greek / English) tourism portal for Aiani Kozanis and four neighbouring areas, with an admin panel.
Nuxt 4, Vue 3, TypeScript, Tailwind CSS, Prisma 7 + PostgreSQL, Vercel Blob for photos.

## Run it locally

Needs Node 22 (see `.nvmrc`) and a local PostgreSQL database. Copy `.env.example` to `.env` and fill in the variable
names listed there (never commit `.env`).

```powershell
npm install
npm run dev
```

## Checks

```powershell
npm run typecheck
npm run lint
npm test            # unit + integration tests; needs the test database from .env.test
npm run build
npm run test:e2e    # needs a build first; uses its own test database and port 3100
```

## Deploying and content

Deploys go through Git only: a branch push makes a Vercel Preview, a merged pull request releases to Production.
The first release, environment variables, the content migration from the old Joomla site and the admin account are
described step by step in [docs/DEPLOY.md](docs/DEPLOY.md). Design and plan are in `docs/superpowers/`.
