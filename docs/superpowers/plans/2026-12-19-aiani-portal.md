# Aiani Portal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the bilingual (el/en) Aiani Kozanis tourism site with an admin panel, and migrate the old Joomla content into it.

**Architecture:** One Nuxt 4 app (server-rendered public site, `/admin` UI, Nitro server routes) on Prisma 7 + PostgreSQL, photos in Vercel Blob, deployed to Vercel from Git. Pure helpers live in `shared/utils`, data access in `server/services`, thin routes in `server/api`, UI in `components` and `pages`.

**Tech Stack:** Node 22.x, Nuxt 4, Vue 3, TypeScript strict, Tailwind CSS, `@nuxtjs/i18n`, `@nuxt/image`, `nuxt-security`, Zod, Prisma 7 (`@prisma/adapter-pg`), `@node-rs/argon2`, `jose`, `@vercel/blob`, Lucide icons (`lucide-vue-next`), Vitest, Playwright, `@axe-core/playwright`.

**Spec:** `docs/superpowers/specs/2026-12-19-aiani-portal-design.md` (copied into the new repo in Task 1). The visual reference is `mockups/a-panorama/` in the legacy folder (`C:\Claude Code\Aiani`).

## Global Constraints

- **Nuxt 4 layout (decided with Chris on 2026-12-19, replaces "Nuxt 3"):** every path in this plan under `pages/`, `components/`, `layouts/`, `composables/`, `middleware/`, `assets/` lives in `app/` (for example `app/pages/index.vue`); `server/`, `shared/`, `prisma/`, `scripts/`, `tests/` and `i18n/` stay at the repo root. Use `@lucide/vue` (not the deprecated `lucide-vue-next`).
- New public repo `aiani-portal` at `C:\Claude Code\aiani-portal`, separate from the legacy folder; PRs only into `main`; Conventional Commits in English; run `secret-scan.ps1` (skill `project-git-setup`) before every commit; **ask Chris before every commit, push, migration (`prisma migrate`/`db`) and any `vercel` command**; never read or print `.env*` (except `.env.example`).
- `"engines": {"node": "22.x"}` and `.nvmrc` = `22.x` (exact `N.x`, never a range). Commit `package-lock.json`. Prisma 7 only (not 8).
- Verification: red/green runs and the type check (`nuxi typecheck`), lint, tests and build are executed by a **haiku subagent**, not by the implementer; after Tasks 8, 11, 14 and 16, `security-reviewer` then `qa-agent` run in parallel with only the project path and report path in their prompt; findings are summarised to Chris and fixed only after his approval.
- Languages: Greek default, `/el/...` and `/en/...`; `/` redirects to `/el`. Empty English field falls back to Greek.
- Tokens: rust `#954735` (dark `#7a3829`), stone `#ebe6dc`, text `#1c1917`; headings Literata, body Inter (self-hosted); respect `prefers-reduced-motion`; WCAG 2.2 AA.
- Authentication uses argon2id; access JWT in httpOnly, Secure, SameSite Strict cookie, short-lived; refresh token rotating, revocable, stored hashed in PostgreSQL. **No Redis.** Rate limiting is the `nuxt-security` in-memory limiter (accepted risk, written into the project `CLAUDE.md`). CSRF double-submit token plus Origin/Sec-Fetch-Site check on state-changing requests. All input validated by Zod; Prisma receives only parsed fields; every admin route calls `requireAdmin`.
- Uploads: browser to Vercel Blob, JPEG/PNG/WebP, max 12 MB, random names, admin-only token route. Photo pop-up shows the stored file at its real size (800px for migrated photos), never upscaled.
- Vercel: separate Preview and Production databases and Blob stores; `postinstall` = `prisma generate`; pooled `DATABASE_URL` at runtime, `DIRECT_URL` for migrations; `prisma migrate deploy` for production only; show Chris any build-script change that runs Prisma. Secrets only as sensitive dashboard variables, never in `runtimeConfig.public`.
- Core roles: a single role `ADMIN`; the first admin is created by `scripts/create-admin.ts` from env vars at run time.

## Review Focus

1. A place with no photos (about 20 migrated places): cards, gallery and JSON-LD show a placeholder, nothing crashes. (Tasks 5, 8)
2. English page whose English fields are empty: shows Greek text; `hreflang` alternate and sitemap entry for English appear only when English title and body both exist, otherwise `noindex`. (Tasks 3, 11)
3. Greek search input with capitals, accents and final sigma (`ΑΙΑΝΗ`, `αιανη`, `Σερβίων`, `σερβιων`) all find the same place. (Tasks 3, 5)
4. Lightbox with 1 photo (no arrows), with 46 photos, with a photo that fails to load, and keyboard-only use. (Task 9)
5. Unpublished area or place never appears in lists, search, sitemap or by direct URL (404). (Tasks 5, 11)
6. Wrong file type or oversize file at upload and repeated wrong logins are refused. (Tasks 4, 14)

---

### Task 1: Scaffold the repository

**Files:** Create the whole project skeleton in `C:\Claude Code\aiani-portal`: `package.json`, `.nvmrc`, `nuxt.config.ts`, `tsconfig.json`, `tailwind.config.ts`, `eslint.config.js`, `vitest.config.ts`, `playwright.config.ts`, `.gitignore`, `.gitattributes`, `.env.example`, `CLAUDE.md`, `docs/superpowers/specs/…design.md`, `docs/superpowers/plans/…plan.md`, `tests/unit/smoke.test.ts`.

**Interfaces:** Produces npm scripts `dev`, `build`, `typecheck` (`nuxi typecheck`), `lint`, `test` (Vitest), `test:e2e` (Playwright), `postinstall` (`prisma generate`, added in Task 2).

- [ ] **Step 1:** Check `npm view nuxt dist-tags`; if the stable line is not 3.x, stop and ask Chris before choosing. Create the Nuxt 4 app with the modules listed in the stack, TypeScript `strict`.
- [ ] **Step 2:** Write `tests/unit/smoke.test.ts` asserting `1 + 1 === 2`; add `CLAUDE.md` with Chris's global overrides: no Redis, in-memory limiter, accepted-risk paragraph from the spec §6, Node 22.x, commands, architecture one-liner.
- [ ] **Step 3:** Use skill `project-git-setup` for `.gitignore`/`.gitattributes` (`* text=auto eol=lf`), `git init` on `main`, secret scan, and the initial commit; ask Chris before `gh repo create --public`.
- [ ] **Step 4:** Subagent runs `npm run typecheck && npm run lint && npm test && npm run build`; Expected: all pass.

### Task 2: Prisma schema and data client

**Files:** Create `prisma/schema.prisma`, `prisma.config.ts`, `server/utils/prisma.ts`, `tests/integration/schema.test.ts`, `tests/integration/db.ts`.

**Interfaces:** Produces `prisma` (`PrismaClient` built with `PrismaPg({connectionString: DATABASE_URL})`) and the models from spec §5: `Area`, `Place` (enum `Section { SIGHTSEEING ENVIRONMENT }`), `Photo`, `SiteText`, `User` (enum `Role { ADMIN }`), `RefreshToken`. Slugs are unique per scope (`Area.slug` global, `Place.slug` per `areaId`). `Place.facts` is `Json?`; `Place.searchText` is `String`.

- [ ] **Step 1:** Ask Chris for a local or disposable PostgreSQL `DATABASE_URL`/`DIRECT_URL` (docker or local); he puts them in `.env.test`. Never use Production.
- [ ] **Step 2:** Write `schema.test.ts`: creates an Area, a Place with two Photos, asserts `place.photos` ordered by `order`, asserts a duplicate `(areaId, slug)` throws, asserts deleting an Area is refused while it has Places (`onDelete: Restrict`). Run: fails (no schema).
- [ ] **Step 3:** Write the schema and `prisma.config.ts` (`datasource.url = process.env.DIRECT_URL`), the client singleton, and `"postinstall": "prisma generate"`. Ask Chris to approve and run `prisma migrate dev --name init` against the test database.
- [ ] **Step 4:** Subagent runs the integration tests; Expected: pass. Commit after approval.

### Task 3: Shared pure helpers

**Files:** Create `shared/utils/slug.ts`, `shared/utils/search.ts`, `shared/utils/lang.ts`, `shared/utils/share.ts`, `shared/types.ts`; tests in `tests/unit/` for each.

**Interfaces:**
- `slugify(input: string): string` (Greek to Latin, ELOT 743 style, lower-case, hyphens)
- `normalizeSearch(input: string): string` (lower-case, strip accents, `ς`→`σ`, collapse spaces)
- `buildSearchText(parts: Array<string | null | undefined>): string`
- `type Lang = 'el' | 'en'`; `pick(el: string, en: string | null | undefined, lang: Lang): string`; `hasEnglish(item: { titleEn?: string | null; bodyEn?: string | null }): boolean`
- `mailtoHref(title: string, url: string): string`
- DTO types in `shared/types.ts`: `PhotoDTO {id, url, width, height, alt, caption}`, `PlaceCardDTO {slug, areaSlug, section, title, cover: PhotoDTO | null}`, `PlaceDTO` (card + `body`, `facts`, `lat`, `lng`, `photos`, `hasEnglish`), `AreaDTO {slug, name, intro, panelPhoto, placeCount}`.

- [ ] **Step 1:** Write failing tests with these exact assertions: `slugify('Ναός Αγίου Δημητρίου') === 'naos-agiou-dimitriou'`; `slugify('Σέρβια') === 'servia'`; `normalizeSearch('ΣΕΡΒΊΩΝ') === normalizeSearch('σερβιων')`; `normalizeSearch('Αιανή') === 'αιανη'`; `pick('Γεια', '', 'en') === 'Γεια'`; `pick('Γεια', 'Hello', 'en') === 'Hello'`; `hasEnglish({titleEn:'a', bodyEn:''}) === false`; `mailtoHref('A & B', 'https://x.gr/el/a') === 'mailto:?subject=A%20%26%20B&body=A%20%26%20B%0Ahttps%3A%2F%2Fx.gr%2Fel%2Fa'`.
- [ ] **Step 2:** Subagent runs them; Expected: FAIL (not defined). Implement the functions (transliteration table inside `slug.ts`). Subagent re-runs; Expected: PASS. Commit after approval.

### Task 4: Authentication, CSRF and rate limiting

**Files:** Create `server/utils/password.ts`, `server/utils/tokens.ts`, `server/utils/auth.ts`, `server/api/auth/login.post.ts`, `logout.post.ts`, `refresh.post.ts`, `me.get.ts`, `scripts/create-admin.ts`; modify `nuxt.config.ts` (security block); tests `tests/integration/auth.test.ts`.

**Interfaces:**
- `hashPassword(plain: string): Promise<string>` (argon2id), `verifyPassword(hash: string, plain: string): Promise<boolean>`
- `signAccessToken(user: {id: string; role: 'ADMIN'}): Promise<string>` (15 min), `verifyAccessToken(token (string)): Promise<{id: string; role: 'ADMIN'} | null>`
- `issueRefreshToken(userId: string): Promise<{ token (string); expiresAt: Date }>` (random 32 bytes, SHA-256 hash stored), `rotateRefreshToken(token (string)): Promise<{ userId: string; token (string); expiresAt: Date } | null>`; reuse of a rotated token revokes all of that user's tokens.
- `requireAdmin(event: H3Event): Promise<{ id: string; email: string }>` throws 401/403.
- `nuxt.config.ts` `security`: CSRF on, `rateLimiter` default 150 per 5 min, and route rules for `/api/auth/login` and `/api/auth/refresh` with `tokensPerInterval: 5, interval: 60_000`.

- [ ] **Step 1:** Write failing tests: correct login sets the two cookies (access cookie `HttpOnly; Secure; SameSite=Strict`); wrong password returns 401 with a generic message; the 6th login in a minute returns 429; refresh rotates the token and the old one then fails; replaying the old token revokes the family; `GET /api/admin/ping` without cookie returns 401; a POST without the CSRF token returns 403; deactivated users cannot log in.
- [ ] **Step 2:** Subagent runs; Expected: FAIL. Implement; `scripts/create-admin.ts` reads `ADMIN_EMAIL`, `ADMIN_PASSWORD` from the environment (min 12 characters, Zod) and never logs the password.
- [ ] **Step 3:** Subagent runs; Expected: PASS. Run `npm audit` and report. Commit after approval.

### Task 5: Content services and public API

**Files:** Create `server/services/content.ts`, `server/api/areas/index.get.ts`, `server/api/areas/[slug].get.ts`, `server/api/places/[area]/[place].get.ts`, `server/api/search.get.ts`, `server/api/home.get.ts`; test `tests/integration/content.test.ts`.

**Interfaces (all take `lang: Lang`, apply `pick`, and return only `published` rows):**
- `listAreas(lang): Promise<AreaDTO[]>`; `getArea(slug, lang): Promise<(AreaDTO & { places: PlaceCardDTO[] }) | null>`
- `getPlace(areaSlug, placeSlug, lang): Promise<(PlaceDTO & { nearby: PlaceCardDTO[] }) | null>`
- `searchPlaces(q: string, lang): Promise<PlaceCardDTO[]>` (normalised `ILIKE` on `searchText`, max 50, empty `q` returns `[]`)
- `getHomeCounts(): Promise<{ areas: number; places: number; photos: number }>`
- Routes read `?lang=`, validate with Zod, return 404 for unknown/unpublished.

- [ ] **Step 1:** Write failing tests: unpublished area and place are absent everywhere and their routes return 404; a place without photos has `cover === null`; `searchPlaces('ΑΙΑΝΗ')`, `('αιανη')`, `('Σερβίων')` and `('σερβιων')` return the same ids; English request with empty `titleEn` returns the Greek title; nearby excludes the place itself.
- [ ] **Step 2:** Subagent runs; Expected: FAIL. Implement (`buildSearchText` result is saved by the admin routes in Task 13). Re-run; Expected: PASS. Commit after approval.

### Task 6: Design system, layout and toolbar

**Files:** Create `assets/css/main.css`, `layouts/default.vue`, `components/SiteHeader.vue`, `components/AreaNav.vue`, `components/Toolbar.vue`, `components/SiteFooter.vue`, `i18n/locales/el.json`, `i18n/locales/en.json`; modify `nuxt.config.ts` (i18n: `strategy: 'prefix'`, default `el`, redirect `/` to `/el`, fonts); test `tests/unit/toolbar.test.ts`.

**Interfaces:** `Toolbar.vue` (no props) renders: a search `<form role="search">` with the magnifier button inside the input's pill that navigates to the localised `/search?q=`, a print button calling `window.print()`, an `<a>` whose `href` is `mailtoHref(document.title, location.href)` computed on the client, a language link to the same path in the other locale. All icon buttons have `aria-label`s. `AreaNav.vue` takes `areas: AreaDTO[]` and marks the current one `aria-current="page"`. `layouts/default.vue` includes a skip link, and `@media print` hides `SiteHeader`, `Toolbar`, `SiteFooter`.

- [ ] **Step 1:** Write failing component tests (Vitest + Vue Test Utils): toolbar search input submits to `/el/search?q=...`; the mail link `href` equals `mailtoHref` of the given title and URL; the language link on `/el/aiani` points to `/en/aiani`; every button has an accessible name.
- [ ] **Step 2:** Subagent runs; FAIL. Build the components to match `mockups/a-panorama/` (same classes and tokens, Literata/Inter via the fonts module). Re-run; PASS. Commit after approval.

### Task 7: Home page (panorama)

**Files:** Create `pages/index.vue` (served at `/el` and `/en` by the i18n prefix strategy from Task 6), `components/Panorama.vue`, `components/ThemeTiles.vue`, `components/StatsRow.vue`, `server/services/texts.ts`; test `tests/unit/panorama.test.ts`.

**Interfaces:** `getSiteText(key: 'home.title' | 'home.intro' | 'footer', lang: Lang): Promise<string>` (reads `SiteText`, English falls back to Greek, returns the i18n default text when the key is missing). The home intro paragraph and the footer use it. `Panorama.vue` props `areas: AreaDTO[]`; the first area (Aiani) is wider (`flex-[2.4]`), panels expand on hover and focus within, stack vertically below `md`, each is a link with the area's name and place count text; photo falls back to a stone-coloured block when `panelPhoto` is null. `StatsRow` shows `getHomeCounts()` values.

- [ ] **Step 1:** Write failing tests: renders one link per area in order; the first has the "wide" class; a null `panelPhoto` renders no `<img>` and still has the area name; reduced-motion class is applied via the `motion-reduce` utilities.
- [ ] **Step 2:** FAIL, implement from mockup `home.html`, PASS. Commit after approval.

### Task 8: Area and place pages

**Files:** Create `pages/[area]/index.vue`, `pages/[area]/[place].vue`, `components/PlaceGrid.vue`, `components/SectionTabs.vue`, `components/PhotoGallery.vue` (thumbnails only; pop-up in Task 9), `components/Breadcrumb.vue`, `components/FactCards.vue`; test `tests/unit/place-page.test.ts`.

**Interfaces:** `SectionTabs.vue` props `{ section: 'SIGHTSEEING' | 'ENVIRONMENT' | 'ALL' }`, emits `update:section`; `PhotoGallery.vue` props `photos: PhotoDTO[]`, emits `open(index: number)`; large photo plus thumbnail row, 1 photo shows no thumbnails. "See on map" button links `https://www.google.com/maps?q={lat},{lng}` and exists only when both coordinates are set. Unknown area/place sends a real 404 (`createError({statusCode: 404})`).

- [ ] **Step 1:** Write failing tests: place with no photos shows a placeholder and no gallery; map button absent without coordinates, present with them; facts card block absent when `facts` is empty; section tab filters the grid; breadcrumb ends with `aria-current="page"`.
- [ ] **Step 2:** FAIL, implement from `a-panorama/place.html`, PASS. Run the security and QA agents (see constraints). Commit after approval.

### Task 9: Photo pop-up (lightbox)

**Files:** Create `components/Lightbox.vue`, `composables/useLightbox.ts`; test `tests/unit/lightbox.test.ts`; wire into `PhotoGallery.vue`.

**Interfaces:** `Lightbox.vue` props `photos: PhotoDTO[]`, `modelValue: number | null` (index, `null` = closed), emits `update:modelValue`. Uses native `<dialog>` (`showModal()`), shows the image at its `width`×`height` capped by `max-width: 100vw; max-height: 100vh` (no upscaling), caption, `n / total`, close, previous and next buttons (hidden when `photos.length === 1`). Escape and backdrop click close; ArrowLeft/ArrowRight navigate and wrap; horizontal swipe over 50px navigates; focus returns to the opener on close; a failed image shows a text message with the caption, not a broken icon.

- [ ] **Step 1:** Write failing tests: opening at index 2 shows photo 2 and `3 / 46` for 46 photos; ArrowRight on the last photo shows the first; Escape emits `null`; with one photo no previous/next buttons; an `error` event on the image shows the fallback message; the image's rendered width never exceeds `photo.width`.
- [ ] **Step 2:** FAIL, implement, PASS. Add a Playwright test in Task 16 for focus return. Commit after approval.

### Task 10: Search page

**Files:** Create `pages/search.vue`, `components/SearchResult.vue`; test `tests/unit/search-page.test.ts`.

**Interfaces:** Reads `route.query.q`, calls `/api/search`, shows result count, "no results" state with a hint, results as `PlaceCardDTO` cards; the input is prefilled and labelled; page is `noindex`.

- [ ] **Step 1:** Write failing tests for: empty query (prompt text, no request), no results message, results order preserved, the heading announces the count (`aria-live="polite"`).
- [ ] **Step 2:** FAIL, implement, PASS. Commit after approval.

### Task 11: SEO, sitemap and structured data

**Files:** Create `composables/usePageSeo.ts`, `server/routes/sitemap.xml.ts`, `server/routes/robots.txt.ts`; modify pages to call `usePageSeo`; test `tests/integration/seo.test.ts`.

**Interfaces:** `usePageSeo(input: { title: string; description: string; image?: string; hasEnglish: boolean; path: string; noindex?: boolean }): void` sets title, description, canonical, Open Graph, `hreflang` (the `en` alternate only when `hasEnglish`), `noindex` on a Greek-fallback English page; place pages add `TouristAttraction` JSON-LD (name, description, image if any, `geo` only with coordinates). `sitemap.xml` lists published pages only, English URLs only when `hasEnglish`. `robots.txt` disallows `/admin` and `/api`.

- [ ] **Step 1:** Write failing tests: sitemap omits an unpublished place and an English URL without English text; `/admin/login` responds with `X-Robots-Tag: noindex`; JSON-LD has no `geo` without coordinates and no `image` without photos.
- [ ] **Step 2:** FAIL, implement, PASS. Run security and QA agents. Commit after approval.

### Task 12: Admin shell, login and users

**Files:** Create `layouts/admin.vue`, `pages/admin/login.vue`, `pages/admin/index.vue`, `pages/admin/users.vue`, `middleware/admin.ts`, `server/api/admin/users/index.get.ts`, `index.post.ts`, `[id].patch.ts`, `composables/useCsrfFetch.ts`; test `tests/integration/admin-users.test.ts`.

**Interfaces:** Admin API routes call `requireAdmin`. `POST /api/admin/users` body `{ email, password }` (Zod: valid email, password at least 12 characters) creates an `ADMIN`; `PATCH /api/admin/users/:id` body `{ active?: boolean, password?: string }`; an admin cannot deactivate their own account; deactivation revokes their refresh tokens. The admin layout has a nav (Areas, Places, Site texts, Users, Log out) and is `noindex`. `useCsrfFetch` wraps `$fetch` adding the CSRF header.

- [ ] **Step 1:** Write failing tests: creating a user with a short password returns 400; duplicate email returns 409; self-deactivation returns 400; deactivated user's existing refresh token no longer works; list never includes password hashes.
- [ ] **Step 2:** FAIL, implement (login page: labelled fields, error text next to the form, keyboard friendly), PASS. Commit after approval.

### Task 13: Admin content management (areas, places, site texts)

**Files:** Create `pages/admin/areas/index.vue`, `areas/[id].vue`, `pages/admin/places/index.vue`, `places/[id].vue`, `pages/admin/texts.vue`, `components/admin/FactsEditor.vue`, `components/admin/BilingualField.vue`, `server/api/admin/areas/*`, `places/*`, `texts/*`, `server/validators/content.ts`; test `tests/integration/admin-content.test.ts`.

**Interfaces:** Zod schemas `areaInput`, `placeInput` in `server/validators/content.ts` (Greek title/body required, English optional, `lat` −90..90 and `lng` −180..180 both-or-neither, `section` enum, `order` int, `published` boolean, `facts` array of `{labelEl, labelEn?, valueEl, valueEn?}`). On create and update the routes set `slug` (editable; defaults to `slugify(titleEl)`, unique-checked with a `-2` suffix) and `searchText = buildSearchText([titleEl, titleEn, bodyEl, bodyEn, areaNames])`. Deleting an area with places returns 409; deleting a place deletes its Photo rows (not Blob files; Task 14 removes those).

- [ ] **Step 1:** Write failing tests: invalid `lat` without `lng` returns 400; saving a place stores a normalised `searchText` that matches `normalizeSearch('ΣΕΡΒΙΩΝ')`; duplicate slug gets `-2`; unauthenticated requests return 401; deleting an area with places returns 409; `published: false` removes the place from the Task 5 public API.
- [ ] **Step 2:** FAIL, implement with the two-column Greek/English editor (English placeholder shows the Greek text as a hint), PASS. Commit after approval.

### Task 14: Photo upload and management

**Files:** Create `server/api/admin/upload.post.ts`, `server/api/admin/photos/*`, `components/admin/PhotoUploader.vue`, `components/admin/PhotoList.vue`; test `tests/integration/photos.test.ts`.

**Interfaces:** `POST /api/admin/upload` runs `requireAdmin`, then `handleUpload` from `@vercel/blob/client` with `onBeforeGenerateToken` returning `{ allowedContentTypes: ['image/jpeg','image/png','image/webp'], maximumSizeInBytes: 12 * 1024 * 1024, addRandomSuffix: true }` (blobs are public). `POST /api/admin/photos` body `{ placeId | areaId, url, width, height }` (Zod; `url` must start with the configured Blob host) creates a Photo at the end of the order; `PATCH /api/admin/photos/:id` updates captions and alt in both languages; `PUT /api/admin/places/:id/photos/order` body `{ ids: string[] }` must be a permutation of the place's photo ids; `DELETE` removes the row and the Blob file; `PUT /api/admin/areas/:id/panel` sets the panorama photo. The uploader reads `width`/`height` in the browser before registering.

- [ ] **Step 1:** Write failing tests (Blob calls mocked): token route refuses unauthenticated calls and returns constraints for admins; registering a URL from another host returns 400; reorder with a missing or foreign id returns 400; delete calls Blob `del` once.
- [ ] **Step 2:** FAIL, implement (drag-and-drop reorder plus up/down buttons for keyboard use), PASS. Run security and QA agents. Commit after approval.

### Task 15: Content migration script

**Files:** Create `scripts/migrate/parse-sql.ts`, `scripts/migrate/plan.ts`, `scripts/migrate/run.ts`, `scripts/migrate/report.ts`, fixtures `tests/fixtures/jos_categories.sample.sql`, `jos_easygallery.sample.sql` (a handful of real rows); tests `tests/unit/migrate.test.ts`.

**Interfaces:**
- `parseInserts(sql: string, table: 'jos_categories' | 'jos_easygallery'): CategoryRow[] | GalleryRow[]` (handles quoted strings, `''` and `\'` escapes, Greek text, multi-line values)
- `buildPlan(categories: CategoryRow[], gallery: GalleryRow[], files: Set<string>): MigrationPlan` with `areas` (ids 14-18 named Αιανή, Σέρβια, Βελβεντό, Καμβούνια, Λιβαδερό, in that order), `places` (ids 29-86; section from the parent chain 19/21/23/25/27 = `SIGHTSEEING`, 20/22/24/26/28 = `ENVIRONMENT`), `photos` (with resolved file names), `gaps: Gap[]`. Place body = common description of its rows, or empty when rows differ (each row's text becomes that photo's caption); places and photos keep the old `ordering`.
- `run.ts <dumpFile> <photosDir> <fallbackPhotosDir>` (run as `npm run migrate -- ...`; the first argument is the full dump `aiani.sql`, because the `backups/` exports are an older schema without the English category names) writes to the database in `DATABASE_URL` and uploads to Blob; flag `--dry-run` writes only the report; refuses to run when `DATABASE_URL` contains the string `production` without `--i-am-sure`.
- `report.ts` writes `migration-report.md` listing every `Gap` (kinds: `missing-file`, `unreadable-file`, `empty-path`, `unlinked-file`, `orphan-category`, `place-no-photo` (such a place is created unpublished), `place-no-text`, `place-no-english`, `area-no-intro`, `duplicate-description`).

- [ ] **Step 1:** Write failing tests with the fixtures: `parseInserts` returns the right column count for a row containing `''` and a newline; id 29 maps to Aiani/`SIGHTSEEING` and id 39 to Aiani/`ENVIRONMENT`; a row whose file is absent is skipped and reported as `missing-file`; a row with path `.jpg` is `empty-path`; rows for category 58 are `orphan-category`; a place with 46 differing descriptions has an empty body and 46 captions.
- [ ] **Step 2:** FAIL, implement, PASS. Then ask Chris to run `run.ts --dry-run` and review `migration-report.md`; the real runs (Preview first, then Production) are Chris's. Commit after approval.

### Task 16: End-to-end, accessibility and deployment prep

**Files:** Create `tests/e2e/public.spec.ts`, `tests/e2e/admin.spec.ts`, `tests/e2e/a11y.spec.ts`, `.env.example`, `docs/DEPLOY.md`; modify `package.json` only after showing Chris any Prisma-related build script change.

**Interfaces:** Playwright runs against `nuxt preview` with a seeded test database.

- [ ] **Step 1:** Write tests: home shows five panels and Aiani first; opening a thumbnail shows the pop-up, Escape closes it and focus returns to the thumbnail; search `ΣΕΡΒΙΩΝ` finds the Servia lake; the print button calls `window.print` (stubbed); the mail link contains the page URL; EN switch keeps the same page; login, create a place with a photo (Blob mocked), see it public, unpublish it, get 404; axe finds no serious or critical violations on home, area, place, search and admin login at 375px and 1280px.
- [ ] **Step 2:** Subagent runs the full suite; fix failures. Write `docs/DEPLOY.md` (variables by name only, Preview vs Production databases and Blob stores, who runs which command, the order: migrate Preview, seed admin, run migration script, check, PR to `main`). Run `security-reviewer` and `qa-agent`; summarise to Chris.
- [ ] **Step 3:** With Chris's approval, open the PR from the feature branch; Vercel creates the Preview; Chris checks it and approves the merge.

---

**Out of scope for this plan (per spec):** embedded map, contact form, events, analytics, extra roles, third language, redirects from old URLs.
