# Changelog

All notable changes to VOLQ AI are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased] - 2026-11-26

### Added
- **Homepage & White-Label Customization Studio (`Settings > Homepage & Branding`)**: Added additive migration `009_homepage_studio.sql` (`site_branding_config` and `homepage_assets` with SQLite + PostgreSQL parity), strict URL sanitizer (`sanitizeHomepageUrl`) & Zod validation (`apps/server/src/lib/homepageConfig.ts`), admin RBAC + CSRF endpoints (`/api/public/homepage-config` with ETag invalidation, `/api/public/homepage-assets/:kind`, `/api/admin/homepage-config`, `/reset`, and `<= 512 KB` PNG/JPEG/WEBP/sanitized-SVG `/assets/:kind` uploads), responsive Homepage Studio UI with live Desktop/Mobile preview across Obsidian/AMOLED/Frost, full navigation/CTA/card/footer editors, JSON export/import, URL prefill support (`?prompt=...`), and full test coverage.
- **SEO Pre-Rendering, Public Routes & GitHub Pre-Push Cleanup**: Added static pre-rendered HTML for `/`, `/about`, `/docs`, `/login` (with `noindex, follow`), and `/404` via React 18 SSR; generated local `og-image.png` (`1200x630`), PNG icons (`180`/`192`/`512`), `robots.txt`, git-dated `sitemap.xml`, and Home `@graph` JSON-LD; updated Fastify `staticServe.ts` and `nginx.conf` for real HTTP `404` responses and `X-Robots-Tag: noindex, nofollow` on private SPA routes; added `npm run seo:check`, package repository/homepage metadata, expanded `.gitignore`, `CONTRIBUTING.md` pre-push checklist, and cleaned personal local paths from tracked audit logs.
- **Skills Markdown Import & Responsive Dialog Fix**: Fixed the Settings -> Skills Create/Edit dialog height clipping at compact viewports (`1366x655`, `1280x600`, `375x667`, 125%/150% zoom) using a viewport-capped `dvh` flex column with fixed header, scrollable `min-h-0` body, flexing 6-row minimum instructions textarea, pinned `"Cancel"` / `"Create Skill"` (`"Save changes"`) footer, inline `aria-invalid` validation, and in-dialog server error reporting; added pure `parseSkillMarkdown` + `.md`/`.markdown` upload and drag-and-drop import (256 KB / UTF-8 / null-byte guards, over-limit token reporting without silent truncation, and unsaved-edits replacement confirmation).
- **Free-Models-Only Connection Filtering**: Added additive migration `008_free_models_only.sql` (`free_models_only`, `pricing_supported`, `total_models_count`, `free_models_count` on `connections` for SQLite & PostgreSQL), pure `detectFreeModels` detection grounded in provider-published pricing fields, server-side discovery/refresh/catalog enforcement with `isFree` flags, `"Import free models only"` toggle & `"X of Y models are free"` / `"No free models found for this provider"` status in Admin Connections, `"Free"` badges in `ModelPicker`, and historical chat unavailability banners while preserving past messages.
- **Side-by-Side Model Compare**: Concurrent 2–4 model streaming endpoint (`POST /api/chats/compare/stream`), winner chat promotion (`POST /api/chats/compare/accept`), and `/compare` UI with synchronized desktop columns and mobile tab switching.
- **Personal Skills & Context Injection**: Opened Skills management to standard users in Settings, enforced `skills_limits` (`maxSkillTokens`, `maxSkillsPerUser`, `maxSkillsPerMessage`, `allowUserSharing`) + `/api/admin/skills/limits`, and wired per-message skill selection (`skillIds` + `message_skills` persistence).
- **Server-Backed Voice (STT & TTS)**: Added SSRF-checked OpenAI-compatible & ElevenLabs STT/TTS proxy endpoints (`/api/voice/config`, `/api/voice/transcribe`, `/api/voice/synthesize`, `/api/admin/voice`) with encrypted API keys, daily minute quotas (`voice_usage`), Admin Voice Settings UI, and automatic browser Web Speech fallback.
- **Revocable Chat Share Links**: Added additive migration `007_chat_shares.sql` (`chat_shares` + `voice_usage`), owner-isolated share/revoke endpoints (`/api/chats/:id/share`, public `GET /api/shares/:token`), Share dialog in chat `TopBar`, and isolated read-only `/share/:token` page.

### Changed & Fixed
- **Security Hardening**: Enforced PostgreSQL TLS certificate verification except explicit `sslmode=no-verify`, fail-closed DNS + IP-pinned `ssrfSafeFetch` with `redirect: 'manual'`, OAuth `endpointOverrides` SSRF validation + `dynamicOverrides` merge on `/test`, strict `email_verified === true` on OIDC/Microsoft/GitHub linking, authenticated/HMAC-gated `/api/auth/verification-status`, cached AES-256-GCM key derivation, >=32-char production secret enforcement, missing-Origin CSRF defense + HTTPS `cookieSecure` auto-default, 7-provider identity hydration, and owner/admin gating on `GET /api/users/:id/avatar`.
- **Data, RAG & CI**: Moved remote embedding HTTP requests outside DB transactions in `knowledge.ts`, added RAG vector similarity relevance floor, updated `migrate-sqlite-to-postgres.ts` for all tables + FTS/pgvector backfill + `chat_shares`/`voice_usage`, eliminated N+1 queries in `/api/usage`, added `006_audit_hardening.sql` global skill slug uniqueness, unified timestamp parsing (`normalizeDbTimestamp`), and wired PostgreSQL + pgvector service healthchecks into CI and Docker Compose.
- **UI, Accessibility & Performance**: Completed CSS semantic variables across Obsidian/AMOLED/Frost, fixed Model Parameters popover surface & Escape behavior, fixed Frost preview contrast and mobile `UsageLimitsSection` stacked cards, stabilized dynamic `1440×900 ↔ 375×812` composer resize & starter-prompt updates, virtualized `MessageList` (`@tanstack/react-virtual`), split Vite vendor chunks below 500 kB, replaced `/auth` broken links with `/login`, synced app version `1.0.0` from `package.json`, aligned `CONTRIBUTING.md`, `THIRD_PARTY_NOTICES.md`, and shared 4-image / 5 MB attachment constants.

## [1.0.0] - 2026-11-13

### Initial Open-Source Release

#### Added
- **Dual Database Architecture**: Complete support for embedded SQLite (with WAL mode via `better-sqlite3`) and PostgreSQL with `pgvector` via Kysely query builder.
- **Cinematic Onboarding**: Full-screen welcome screen with mountain landscape backdrop, responsive layout, and first-run admin bootstrap flow.
- **Multi-Provider LLM Relay**: Connect Ollama, vLLM, OpenAI, and any OpenAI-compatible inference servers with real-time SSE streaming.
- **Multi-Model Comparison**: Side-by-side prompt benchmarking and simultaneous generation across multiple models.
- **Voice & Vision Features**:
  - Direct camera capture modal with front/rear camera toggling.
  - Speech-to-Text (STT) powered by browser Web Speech API.
  - Text-to-Speech (TTS) assistant read-aloud controls.
- **Custom Skills & System Prompts**: User-created and admin-managed skills injected into model context dynamically.
- **OAuth Multi-Provider Sign-In**: Built-in support for Google, Discord, GitHub, Microsoft, GitLab, LinkedIn, and standard OpenID Connect (OIDC).
- **Knowledge Base (RAG)**: Document parsing (PDF, Word, Text, Markdown), chunking, semantic embedding generation, and vector retrieval.
- **Usage Limits & Quotas**: Admin-configurable daily message and token limits with per-user overrides.
- **Themes & UI Polish**: Obsidian, AMOLED pure black, and Frost light themes with smooth glassmorphism.
- **Security Hardening**: Argon2id password hashing, CSRF double-submit token protection, IDOR barrier enforcement, constant-time secret comparison, and SSRF loopback filtering.
