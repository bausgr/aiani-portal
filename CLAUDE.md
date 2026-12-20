# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Bilingual (Greek `el` default, English `en`) tourism portal for Aiani Kozanis and four neighbouring areas (Servia, Velvedo, Kamvounia, Livadero), with an admin panel. It replaces an offline 2008 Joomla site; the legacy files and photos live outside this repo (`C:\Claude Code\Aiani`) and are only read by the one-time migration script. Design: `docs/superpowers/specs/2026-12-19-aiani-portal-design.md`. Plan: `docs/superpowers/plans/2026-12-19-aiani-portal.md`. Visual reference: mockup direction A "Panorama" (rust `#954735`, stone `#ebe6dc`, Literata + Inter).

## Stack

Nuxt 4 (source in `app/`; `server/` and `shared/` at the repo root), Vue 3, TypeScript strict, Tailwind CSS v4, Prisma 7 + PostgreSQL, Vercel Blob for photos, Vitest, Playwright. Node `22.x` (pinned in `.nvmrc` and `engines`).

## Commands

- `npm run dev` / `npm run build` / `npm run preview`
- `npm run typecheck`, `npm run lint`
- `npm test` (Vitest); one file: `npx vitest run tests/unit/section.test.ts`; one test: `npx vitest run -t "keeps the chosen photo"`
- `npm run test:e2e` (Playwright; run `npm run build` first, it serves the built preview on port 3100). It resets the test database named in `.env.test`, seeds it (`tests/e2e/seed.ts`) and mocks Blob and `window.print`. If Playwright wants a Chromium build that is not installed, set `PLAYWRIGHT_CHROMIUM_PATH` to an installed browser executable (or run `npx playwright install chromium`).
- `npm run create-admin` and `npm run migrate -- <dump> <photosDir> <fallbackDir> [--dry-run]`: run by Chris against Preview/Production, never by Claude. See `docs/DEPLOY.md`.

## Deliberate deviations from the global defaults

- **No Redis, no shared rate-limit store.** Rate limiting uses the in-memory limiter in `nuxt-security`, configured in `nuxt.config.ts`.
  **Accepted risk:** on Vercel each server instance keeps its own counters, so an attacker spread across instances gets more attempts than the nominal limit. Argon2id and strong passwords are the main defence for the admin login.
- Refresh tokens are stored hashed in PostgreSQL, not Redis.
- Single role `ADMIN`; the first admin is created by `scripts/create-admin.ts` from env vars at run time.

## Conventions

- Photos are never committed; they live in Vercel Blob. Migrated photos are at most 800px wide, so the pop-up shows them at true size and never upscales.
- An empty English field falls back to the Greek text. An English page advertises `hreflang`/sitemap only when its English title and body both exist.
