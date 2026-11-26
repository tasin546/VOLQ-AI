import React from 'react';
import { Link } from 'react-router-dom';
import { PublicSiteFooter, PublicSiteHeader } from '../components/public/PublicSiteChrome';
import { useUiStore } from '../stores/uiStore';

export const DocsPage: React.FC = () => {
  const appName = useUiStore((s) => s.homepageConfig.brand.appName || 'VOLQ AI');
  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <PublicSiteHeader />

      <main id="main-content" className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-10">
        <header className="space-y-3">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--text)]">
            {appName} Documentation
          </h1>
          <p className="text-base leading-relaxed text-[var(--text-muted)]">
            Quick-start guide for running {appName} locally, connecting Ollama or OpenAI-compatible API
            providers, and configuring Knowledge Base retrieval.
          </p>
        </header>

        <section aria-labelledby="quickstart-heading" className="space-y-4">
          <h2 id="quickstart-heading" className="text-lg font-semibold text-[var(--text)]">
            1. Quick Start (Docker Compose or Local Node.js)
          </h2>

          <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-[var(--text)]">
                Option 1: Install Docker &amp; Run with Docker Compose (Recommended)
              </h3>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                Install <strong className="text-[var(--text)]">Docker Desktop</strong> on macOS or
                Windows (which includes the Compose plugin), or install Docker Engine and{' '}
                <code className="font-mono text-[var(--text)]">docker-compose-plugin</code> on Linux,
                then verify both commands work before starting VOLQ AI:
              </p>
              <pre className="overflow-x-auto rounded-[var(--radius-md)] bg-[var(--bg)] border border-[var(--border)] p-3.5 text-xs font-mono text-[var(--text)] leading-relaxed">
{`# Ubuntu / Debian quick check after installing docker.io or docker-ce:
docker --version
docker compose version`}
              </pre>
            </div>

            <div className="space-y-2 pt-1 border-t border-[var(--border)]">
              <h4 className="text-xs sm:text-sm font-medium text-[var(--text)]">
                Run the project locally with Docker
              </h4>
              <pre className="overflow-x-auto rounded-[var(--radius-md)] bg-[var(--bg)] border border-[var(--border)] p-3.5 text-xs font-mono text-[var(--text)] leading-relaxed">
{`git clone https://github.com/tasin546/VOLQ-AI.git
cd VOLQ-AI
npm run setup:env
docker compose up --build -d`}
              </pre>
              <ul className="list-disc list-inside space-y-1.5 text-xs text-[var(--text-muted)] leading-relaxed">
                <li>
                  Open <code className="font-mono text-[var(--text)]">http://localhost:3000</code> in
                  your browser (<code className="font-mono text-[var(--text)]">volq-web</code> Nginx serves the UI and proxies{' '}
                  <code className="font-mono text-[var(--text)]">/api</code> to{' '}
                  <code className="font-mono text-[var(--text)]">volq-server:3001</code>).
                </li>
                <li>
                  Default SQLite storage persists in the{' '}
                  <code className="font-mono text-[var(--text)]">volq_data</code> Docker volume at{' '}
                  <code className="font-mono text-[var(--text)]">/data/volq.db</code>.
                </li>
                <li>
                  For PostgreSQL + <code className="font-mono text-[var(--text)]">pgvector</code>, set{' '}
                  <code className="font-mono text-[var(--text)]">DATABASE_URL=postgresql://volq:volq@postgres:5432/volq</code>{' '}
                  in <code className="font-mono text-[var(--text)]">.env</code> and run{' '}
                  <code className="font-mono text-[var(--text)]">docker compose --profile postgres up --build -d</code>.
                </li>
                <li>
                  To inspect container logs or stop the stack locally, run{' '}
                  <code className="font-mono text-[var(--text)]">docker compose logs -f</code> or{' '}
                  <code className="font-mono text-[var(--text)]">docker compose down</code>.
                </li>
              </ul>
            </div>
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
            <h3 className="text-sm font-medium text-[var(--text)]">
              Option 2: Run Directly with Local Node.js (&gt;= 20)
            </h3>
            <pre className="overflow-x-auto rounded-[var(--radius-md)] bg-[var(--bg)] border border-[var(--border)] p-3.5 text-xs font-mono text-[var(--text)] leading-relaxed">
{`git clone https://github.com/tasin546/VOLQ-AI.git
cd VOLQ-AI
npm install
npm run setup:env
npm run dev`}
            </pre>
            <p className="text-xs text-[var(--text-muted)]">
              The web client starts on{' '}
              <code className="font-mono text-[var(--text)]">http://localhost:3000</code> (proxied
              to the Fastify server on{' '}
              <code className="font-mono text-[var(--text)]">http://localhost:3001</code>), and the
              first registered user automatically receives the Administrator role.
            </p>
          </div>
        </section>

        <section aria-labelledby="ollama-heading" className="space-y-4">
          <h2 id="ollama-heading" className="text-lg font-semibold text-[var(--text)]">
            2. Connecting Local Ollama
          </h2>
          <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2.5 text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
            <ol className="list-decimal list-inside space-y-2">
              <li>
                Start Ollama locally (default{' '}
                <code className="font-mono text-[var(--text)]">http://localhost:11434</code>, or{' '}
                <code className="font-mono text-[var(--text)]">http://host.docker.internal:11434</code>{' '}
                when running VOLQ AI inside Docker).
              </li>
              <li>
                Open <strong className="text-[var(--text)]">Settings &gt; Administration &gt; Connections</strong>.
              </li>
              <li>
                Choose provider type <strong className="text-[var(--text)]">Ollama</strong>, verify
                private/localhost network access is enabled under the SSRF guard, and click{' '}
                <strong className="text-[var(--text)]">Test</strong> to discover models via{' '}
                <code className="font-mono text-[var(--text)]">/api/tags</code>.
              </li>
            </ol>
          </div>
        </section>

        <section aria-labelledby="openai-heading" className="space-y-4">
          <h2 id="openai-heading" className="text-lg font-semibold text-[var(--text)]">
            3. Connecting OpenAI-Compatible API Keys
          </h2>
          <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2.5 text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
            <ol className="list-decimal list-inside space-y-2">
              <li>
                In <strong className="text-[var(--text)]">Settings &gt; Administration &gt; Connections</strong>,
                select <strong className="text-[var(--text)]">OpenAI-compatible</strong>.
              </li>
              <li>
                Enter the provider base URL (for example{' '}
                <code className="font-mono text-[var(--text)]">https://api.openai.com/v1</code> or
                your vLLM/OpenRouter endpoint) and your API key (stored encrypted with AES-256-GCM).
              </li>
              <li>
                For remote providers that publish per-model pricing in{' '}
                <code className="font-mono text-[var(--text)]">/models</code> (such as OpenRouter),
                you can enable <strong className="text-[var(--text)]">Import free models only</strong>{' '}
                before testing and saving.
              </li>
            </ol>
          </div>
        </section>

        <section aria-labelledby="rag-heading" className="space-y-4">
          <h2 id="rag-heading" className="text-lg font-semibold text-[var(--text)]">
            4. Knowledge Base (RAG) &amp; Database Mode
          </h2>
          <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2 text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
            <p>
              By default, VOLQ AI runs on embedded SQLite with zero external setup. To enable{' '}
              <code className="font-mono text-[var(--text)]">pgvector</code> semantic vector retrieval,
              point <code className="font-mono text-[var(--text)]">DATABASE_URL</code> to a PostgreSQL
              instance with the vector extension enabled; without it, Knowledge Base uploads (PDF,{' '}
              <code className="font-mono text-[var(--text)]">.docx</code>, Markdown, and plain text)
              automatically fall back to full-text chunk retrieval.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                to="/login"
                className="inline-flex items-center px-4 py-2 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                Go to Sign in
              </Link>
              <Link
                to="/about"
                className="inline-flex items-center px-4 py-2 rounded-full border border-[var(--border-strong)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                Privacy &amp; Architecture
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicSiteFooter />
    </div>
  );
};

export default DocsPage;
