<div align="center">

# VOLQ AI

**A private, self-hosted AI workspace for local and remote models.**

Connect Ollama, vLLM, or any OpenAI-compatible API. Keep your conversations, document embeddings, and provider keys on infrastructure you control.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-green.svg)](package.json)
[![Database](https://img.shields.io/badge/Database-SQLite%20%7C%20PostgreSQL-orange.svg)](apps/server/src/db)
[![Frontend](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Tailwind%20v4-61dafb.svg)](apps/web)

<br />

<img src="docs/images/hero.webp" alt="VOLQ AI Workspace Preview" width="100%" />

</div>

---

## Why VOLQ AI?

Most AI chat interfaces are either locked inside proprietary cloud ecosystems or require complicated orchestration just to chat with a local model. 

VOLQ AI was built to solve that: a clean, responsive, single-binary-deployable web workspace that runs out of the box with zero external database dependencies (embedded SQLite with WAL mode), while scaling cleanly to PostgreSQL and `pgvector` whenever you need it.

---

## Key Features

- **Dual Database Architecture**: Runs immediately with embedded SQLite (`better-sqlite3` with WAL mode). Point `DATABASE_URL` to a PostgreSQL instance, and VOLQ AI automatically switches to PostgreSQL with `pgvector` semantic vector retrieval (or full-text search fallback).
- **Free Models Filter for Remote Providers**: Per-connection `"Import free models only"` switch for remote OpenAI-compatible providers that publish per-model `pricing` metadata (such as OpenRouter), importing and exposing only zero-cost models across connection tests, refreshes, and pickers while automatically disabling with helper copy for providers without model-list pricing metadata (such as OpenAI).
- **Side-by-Side Model Compare**: Stream prompts concurrently across 2–4 models on `/compare` with per-column latency, token metrics, stop/retry controls, mobile column tabs, and `"Pick winner & continue"` chat promotion.
- **Voice & Vision Capture**:
  - Direct camera capture modal with front/rear lens switching and validated image attachments (up to 4 images, 5 MB each).
  - Server-backed Speech-to-Text (STT) and Text-to-Speech (TTS) via OpenAI-compatible or ElevenLabs providers with SSRF validation and daily minute quotas, plus automatic browser Web Speech API fallback.
- **Custom Skills System**: Personal and workspace-wide prompt skills accessible to all users in Settings with admin-tunable limits (`maxSkillTokens`, `maxSkillsPerUser`, `maxSkillsPerMessage`, sharing policy), Markdown `.md` import (frontmatter parsing, UTF-8/256 KB guards, review-before-save dialog), and per-message skill selection (`message_skills`).
- **Homepage & White-Label Studio**: Admin-only visual customization (`Settings > Homepage & Branding`) with full white-label branding (name, tagline, meta description, logo/favicon upload or `https://` URL), editable/reorderable header nav links & hero CTA buttons, quick-start prompt bar, feature card icon/copy/visibility management, custom footer links, JSON import/export, and live Desktop/Mobile preview across Obsidian, AMOLED, and Frost.
- **Revocable Read-Only Share Links**: Generate SHA-256-hashed snapshot share links (`/share/:token`) per chat with one-click revocation and zero account or cross-chat exposure.
- **Multi-Provider Single Sign-On**: Built-in support for 7 authentication providers with PKCE, strict verified-email checks, and encrypted state: Google, Discord, GitHub, Microsoft, GitLab, LinkedIn, and generic OpenID Connect (OIDC).
- **Knowledge Base (RAG)**: Upload PDF, Word (.docx), Markdown, or plain text documents. Chunks are embedded and retrieved via `pgvector` or full-text search.
- **Usage Limits & Quotas**: Admin-configurable daily, weekly, or monthly message and token quotas with per-user overrides.
- **Three Handcrafted Themes**:
  - **Obsidian**: Deep dark glassmorphism with subtle highlights.
  - **AMOLED**: True pure black (`#000000`) designed for OLED displays.
  - **Frost**: Clean, high-contrast daylight theme.
- **Responsive Layout**: Tailored single-row mobile composer (`[+] [Input] [Voice/Send]`) and desktop sidebar navigation.

---

## Visual Tour

<table align="center">
  <tr>
    <td width="50%">
      <img src="docs/images/chat-obsidian.png" alt="Obsidian Theme Chat" /><br/>
      <em>Obsidian Theme with Code & Markdown Tables</em>
    </td>
    <td width="50%">
      <img src="docs/images/chat-amoled.png" alt="AMOLED Pure Black Theme" /><br/>
      <em>AMOLED Pure Black (#000000) Interface</em>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/images/welcome.png" alt="Welcome Onboarding Screen" /><br/>
      <em>Cinematic Welcome Screen</em>
    </td>
    <td width="50%">
      <img src="docs/images/settings-oauth.png" alt="OAuth Provider Administration" /><br/>
      <em>Multi-Provider OAuth Configuration</em>
    </td>
  </tr>
</table>

---

## Architecture

```mermaid
graph TD
    User["Web Browser (Desktop / Mobile)"] -->|"HTTP / SSE"| Web["apps/web (React 18 + Vite)"]
    Web -->|"API Proxy / Direct"| Server["apps/server (Fastify Fast HTTP)"]
    
    subgraph Storage ["Data Layer"]
        Server -->|"Kysely ORM"| SQLite["SQLite (Default WAL Mode)"]
        Server -.->|"DATABASE_URL set"| Postgres["PostgreSQL + pgvector"]
    end

    subgraph Inference ["Model Providers"]
        Server -->|"SSRF-Guarded SSE"| Ollama["Local Ollama (:11434)"]
        Server -->|"OpenAI API"| OpenAIEngine["OpenAI / vLLM / LocalAI"]
    end
```

---

## Quick Start

### Option 1: Docker Compose (Recommended)

1. Clone the repository:
   ```bash
   git clone https://github.com/tasin546/VOLQ-AI.git
   cd VOLQ-AI
   ```

2. Initialize your environment file with secure random secrets:
   ```bash
   npm run setup:env
   ```

3. Launch VOLQ AI:
   ```bash
   docker compose up --build -d
   ```

4. Open `http://localhost:3000` in your browser. The first account created automatically receives the **Administrator** role.

---

### Option 2: Local Development Setup (Node.js)

#### Prerequisites
- Node.js `>= 20.0.0`
- npm `>= 9.0.0`

1. Install dependencies:
   ```bash
   npm install
   ```

2. Generate environment secrets:
   ```bash
   npm run setup:env
   ```

3. Start development servers:
   ```bash
   npm run dev
   ```
   The web client will start at `http://localhost:3000` and API proxy at `http://localhost:3001`.

---

## Verification & Testing

Ensure all quality gates pass:

```bash
# Type-check both server and web workspaces
npm run typecheck

# Lint workspace
npm run lint

# Run automated test suites (RBAC, IDOR, Auth, Streaming, Usage)
npm run test

# Production build (includes wallpaper optimization, SEO assets, and SSR pre-rendering)
npm run build

# Verify pre-rendered SEO metadata, JSON-LD, sitemap, and icons
npm run seo:check

# Verify release manifest and leak hygiene
npm run release:check
```

---

## Environment Configuration

| Variable | Description | Default |
| :--- | :--- | :--- |
| `PORT` | Fastify server port | `3001` |
| `HOST` | Fastify host bind address | `0.0.0.0` |
| `NODE_ENV` | Runtime environment (`development`, `production`, `test`) | `production` |
| `DATABASE_PATH` | Path to SQLite database file | `./data/volq.db` |
| `DATABASE_URL` | PostgreSQL connection URL (enables PostgreSQL mode) | _None (SQLite)_ |
| `DATABASE_SSL` | Enable SSL for PostgreSQL connections | `false` |
| `SESSION_SECRET` | Secret key used for signing session cookies (min 32 chars) | _Required_ |
| `ENCRYPTION_KEY` | Secret key used for AES-256-GCM encryption of provider keys | _Required_ |
| `COOKIE_SECURE` | Set `Secure` attribute on cookies (auto-enabled when HTTPS `APP_ORIGIN`/`APP_BASE_URL` is configured) | `false` |
| `TRUST_PROXY` | Trust reverse proxy headers (`X-Forwarded-*`) | `false` |
| `APP_ORIGIN` | Allowed browser origin for CSRF validation | `http://localhost:3000` |
| `APP_BASE_URL` | Base URL used to build OAuth callback URLs | `http://localhost:3000` |
| `MAX_UPLOAD_MB` | Maximum document upload size for knowledge bases (MB) | `25` |

---

## What Leaves Your Server?

Privacy is a fundamental requirement of VOLQ AI. Here is what leaves your machine:

- **Zero Telemetry**: VOLQ AI collects zero usage analytics, telemetry, or tracking pings.
- **Local Models**: When using local inference (such as Ollama or LocalAI), prompts and completions never leave your local network.
- **Cloud Models**: When you explicitly configure a remote provider (e.g. OpenAI, Anthropic-compatible endpoints), prompts are sent directly to that provider using the API key you stored on your server.
- **Encrypted Secrets**: Provider API keys and OAuth secrets are encrypted at rest using AES-256-GCM derived from your `ENCRYPTION_KEY` and are never exposed in API responses.

---

## License & Attribution

This project is open-source software licensed under the [MIT License](LICENSE).

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for full licensing information for open-source dependencies, the Outfit font family, Lucide icons, and photography attribution.
