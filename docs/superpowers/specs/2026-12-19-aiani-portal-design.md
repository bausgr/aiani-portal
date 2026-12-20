# Aiani Kozanis portal: design

Date: 2026-12-19 · Status: draft for approval · Owner: Chris (web agency) for the client, the municipality of Aiani

## 1. Intent

Replace the offline 2008 Joomla 1.0 portal "Πολιτισμός & Περιβάλλον" with a modern, fast, bilingual (Greek/English) tourism site about Aiani in Kozani and four neighbouring areas (Servia, Velvedo, Kamvounia, Livadero). The audience is **potential visitors** deciding where to go. The municipality owns the site and edits it through an admin panel, so content can change without a developer.

Success: a visitor lands on the home page, sees Aiani first, opens a place, looks at its photos in a full-size pop-up, and can print the page, e-mail it to someone, or find it again with search. The municipality can add or fix a place and its photos alone.

## 2. Goals, non-goals, anti-goals

**Goals**
- Keep the old portal's outline (five areas, two sections "Αξιοθέατα / Περιβάλλον", photo + text place pages) in a refreshed look: mockup direction **A · Panorama** (`mockups/a-panorama/`).
- Aiani is the centerpiece; the other four areas are secondary but complete.
- All existing content migrated: 5 areas, 55 places, about 324 photo records, Greek text and the English text that exists.
- Admin panel for areas, places, photos and admin users.
- Good on phones, accessible (WCAG 2.2 AA), good search-engine visibility.

**Non-goals (version 1)**
- No visitor accounts, comments, news, events, shop, booking, contact form, or analytics.
- No embedded interactive map (a "see on map" link opens Google Maps when a place has coordinates).
- No redirects from the old Joomla URLs (the old site is offline).
- No third language.

**Anti-goals** (failure even if it "works")
- Hero or panel photos that look blurry because small originals were stretched.
- English pages that show empty text instead of falling back to Greek.
- Content only the developer can change.
- Secrets in the repository.

## 3. Approaches considered

| Option | Verdict |
|---|---|
| **A. One Nuxt 4 app: public site, `/admin` and server routes together, Prisma 7 + PostgreSQL, deployed from Git to Vercel** | **Chosen** (agreed by Chris). One project, one deploy, server-rendered for SEO. |
| B. Nuxt public site + separate Express API + separate admin SPA | Rejected: three deployables for a small site. |
| C. Ready-made headless CMS (Strapi/Payload) + Nuxt front end | Rejected: ignores the Prisma/Postgres/Vercel workflow and adds a service to host. |

Photo storage: **Vercel Blob** (agreed), database stores addresses; photos inside the repository were rejected because the admin could not change them.

## 4. Look and behaviour (from mockup A)

Design tokens: rust `#954735` (dark `#7a3829`), stone background `#ebe6dc`, white cards, text `#1c1917`. Headings in Literata (serif, includes Greek), body in Inter, both self-hosted. Photos have rounded corners and a dark gradient under the labels. Motion respects `prefers-reduced-motion`.

**Pages** (each exists as `/el/...` and `/en/...`; Greek is the default and `/` redirects to `/el`):

| Page | Content |
|---|---|
| Home `/{lang}` | Title "Πολιτισμός & Περιβάλλον", toolbar, five-area nav, the panorama of five photo panels (Aiani widest, panels expand on hover/focus, stack on mobile), short intro text, counts (places, photos, areas), two theme tiles (Sightseeing, Environment). |
| Area `/{lang}/{area}` | Area header and text, sub-tabs Αξιοθέατα / Περιβάλλον, grid of its places. For Aiani this is the main area page. |
| Place `/{lang}/{area}/{place}` | Breadcrumb, photo gallery (large photo + thumbnails), title, text, optional fact cards, "see on map" button when coordinates exist, e-mail button, nearby places (same area). |
| Search `/{lang}/search?q=` | Results list of places (title, area, section, thumbnail). |
| Not found, error | Simple branded pages. |
| Admin `/admin/...` | Not linked from the site, `noindex`. See section 6. |

**Toolbar (every public page):** search box with a magnifier inside it (submits to the search page), print icon (calls `window.print()`, with a print stylesheet that hides navigation and toolbar), e-mail icon (a `mailto:` link whose subject is the page title and whose body holds the title and the page URL), language switch (EN/EL, keeps the user on the same page in the other language). Icons: Lucide.

**Gallery and pop-up (Chris's requirement):** clicking a thumbnail opens a pop-up window showing the photo at its full pixel dimensions (fitted to the screen if larger than the viewport). The pop-up has previous/next, a counter, the caption, a close button, closes with Escape or a click outside, supports swipe on touch, traps focus while open and returns focus to the thumbnail on close. It uses the native `<dialog>` element. It loads the original uploaded file, not the optimised thumbnail.

**English fallback:** any English field that is empty shows the Greek text. The language switch still works, and the page `lang`/`hreflang` markup stays accurate (pages that are fully Greek are marked `lang="el"` on the fallback text).

## 5. Data model (PostgreSQL via Prisma 7)

- `Area`: slug, `nameEl`, `nameEn?`, `introEl`, `introEn?`, `order`, `published`, `panelPhoto` (a Photo or direct image URL used in the home panorama).
- `Place`: `areaId`, `section` (`SIGHTSEEING` | `ENVIRONMENT`), slug, `titleEl`, `titleEn?`, `bodyEl`, `bodyEn?`, `lat?`, `lng?`, `facts?` (list of label/value pairs in both languages), `order`, `published`, `searchText` (normalised, accent-stripped, lower-case Greek and English text for search).
- `Photo`: `placeId?` or `areaId?`, `url` (Blob), `width`, `height`, `altEl/altEn?`, `captionEl`, `captionEn?`, `order`. A place's cover is its first photo.
- `SiteText`: key plus Greek/English text (home intro, footer).
- `User`: email, argon2id password hash, `role` (only `ADMIN` in v1), `active`.
- `RefreshToken`: user, hash, expiry, revoked flag.

Search: `ILIKE` against `searchText`, built in application code; no raw SQL.

## 6. Admin panel and security

- **Login:** only Chris at first, with the first admin created by a seed script that reads email and password from environment variables at run time. Chris later creates the client's admin account in the admin panel (admins can create, deactivate and reset other admins). One role, `ADMIN`.
- **Sessions:** short-lived access JWT in an httpOnly, Secure, SameSite=Strict cookie; rotating, revocable refresh token stored hashed in PostgreSQL. No Redis.
- **Protection:** every server route checks authentication; CSRF double-submit token plus Origin/Sec-Fetch-Site check on state-changing requests; Zod validation of all input; Prisma receives only parsed, allow-listed fields; exact CORS origins; output escaped, no unsanitised `v-html`.
- **Rate limiting (Chris's decision):** no Redis and no shared store. Use the in-memory rate limiter that ships with `nuxt-security`, configured in `nuxt.config.ts`/server middleware (a Nuxt app has no `app.js`; this is the equivalent place). Strict limits on login and refresh, looser on the rest. **Accepted risk, to be written in the project CLAUDE.md:** on Vercel each server instance keeps its own counters, so an attacker spread across instances gets more attempts than the nominal limit. Argon2id and strong passwords are the main defence.
- **Uploads:** admin-only browser-to-Blob upload (avoids the 4.5 MB request limit); the token route checks the user, allows JPEG/PNG/WebP up to 12 MB, stores under random names. Width and height are read after upload and saved.
- **Admin screens:** list/create/edit/delete (with confirmation) for areas, places, photos (multi-upload, drag to reorder, caption and alt in both languages, pick the area's panorama photo), site texts, and users. Draft/published toggle on areas and places.

## 7. Migration of the old content

A one-time script (Node, in the new repository) reads `backups/jos_categories.sql`, `backups/jos_easygallery.sql` and the photo folders, then fills a chosen database and Blob store. It never runs automatically on Vercel; Chris runs it from his PC against Preview first, then Production.

Mapping: `jos_categories` ids 14-18 become the five areas, in this order and with these names: Αιανή, Σέρβια, Βελβεντό, Καμβούνια, Λιβαδερό (the old nav names, not "Δήμος …"). Ids 19-28 are the section groups (Αξιοθέατα / Περιβάλλον) and are not places. Ids 29-86 are the 55 places, placed in their area and section by parent chain. Each `jos_easygallery` row becomes a Photo of its category. Place text comes from the photo rows' description (identical across a category's photos in most cases); where rows differ (the Macedonian Struggle Museum has 46 different captions) each becomes that photo's caption and the place body is left for editing. Slugs are generated from a Greek-to-Latin transliteration and are editable. Photos come from `content by Vangelis/photo 800X600`; if a file is missing there, from `joomla/images/stories/easygallery`.

**Gap report** (a Markdown file written by the script, for Chris and the client to work through): 33 photo records whose image file exists nowhere, 12 records with no file name, 74 photo files not linked to any record, 3 photo groups for deleted categories (58, 59, 62), places with no photo, places with no text, places with no English text, areas with no description (Servia, Kamvounia), and every duplicate description. Records with missing images are skipped, not invented. Nothing is deleted from the source folders.

**Calls made after the reviewer check (marked as my calls, Chris can change them):**
- *Coordinates:* the old data has none, so `lat/lng` start empty and the "see on map" button stays hidden until the municipality enters them. Entering them is a go-live content task, not part of the build.
- *Photo size:* the largest copy in `content by Vangelis` is 800×533 (the 120 and 285 folders are smaller; the Joomla folder holds the same 800px files). The pop-up therefore shows 800px migrated photos at their true size, centred, never upscaled. Photos uploaded later through the admin keep their original resolution. If larger originals exist, they can be re-uploaded per photo.
- *Aiani area page:* same template as the other areas; Aiani's priority is visual only (first tab, widest home panel). No extra fields.
- *English coverage:* place titles and texts have English in the old data; area intros, section labels and interface texts do not and are translated while building. A page advertises an English alternate (`hreflang`, sitemap) only when both its English title and body exist; otherwise `/en/...` still works but is marked `noindex` and shows the Greek fallback.
- *Ordering:* places follow the old category `ordering`, photos follow the old `ordering` then id.

## 8. Performance, SEO, accessibility

- Server-rendered pages, responsive images through Nuxt Image (AVIF/WebP, several widths, lazy loading, reserved space to avoid layout shift). Hero panels never upscale beyond the source width; originals are 800px, so panel photos are cropped, not enlarged.
- Per-page titles and descriptions, `hreflang`, sitemap, canonical URLs, Open Graph, `TouristAttraction` JSON-LD on place pages.
- WCAG 2.2 AA: semantic landmarks, skip link, visible focus, 4.5:1 contrast (the rust on stone combination is verified at build), keyboard-operable panorama, alt text from the admin (falls back to the place title), labelled icon buttons.

## 9. Delivery and environment

- **Repository:** a new public GitHub repository `aiani-portal` in `C:\Claude Code\aiani-portal`, separate from the legacy folder, so old files and photos are never published. Branches `feature/…`, PRs only into `main`; the secret scan runs before every commit.
- **Stack:** Node.js 22.x (exact `22.x` in `engines` and `.nvmrc`), Nuxt 4, Vue 3, TypeScript strict, Tailwind CSS, Pinia only if shared state needs it, Zod, Prisma 7 (`prisma.config.ts`, PostgreSQL driver adapter, pooled URL at runtime, direct URL for migrations), ESLint, Vitest, Playwright.
- **Vercel:** deploys through Git only. Separate Prisma Postgres databases and separate Blob stores for Production and Preview; secrets added by Chris in the dashboard as sensitive variables. Migrations and the migration/seed script are run by Chris.
- **Verify before any commit:** type check, lint, tests and build by a subagent, then `security-reviewer` and `qa-agent`, as in Chris's workflow.

## 10. What is left to the builder

Slug transliteration table; exact responsive image widths; wording of the Greek and English interface texts, footer and error pages; print stylesheet details; fact-card editing UI; hover/focus timing of the panorama; domain name and cookie/legal text (the site sets no cookies for visitors; only the admin sets a login cookie).
