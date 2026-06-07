# shelter-agent

Self-hosted single-user AI chat with layered memory — deployable to Vercel Hobby. All required services have permanent free tiers.

## Architecture at a glance

- **Frontend**: Next.js 15 (App Router, Node runtime).
- **LLM**: any OpenAI/Anthropic-compatible relay (中转站). Swap providers via env vars.
- **Chat history**: Cloudflare D1 (SQLite) via HTTP API.
- **Image storage**: Cloudflare R2 (S3-compatible). Browser uploads via presigned PUT.
- **RAG**: Upstash Vector (REST).
- **Async jobs** (rolling summary + embedding): Upstash QStash (signed webhooks).
- **Auth**: single password (env var) + iron-session cookie.

Layered context per chat turn:
- **L1** — recent messages, verbatim (~40% of prompt budget)
- **L2** — rolling structured summary; hierarchical (level-1 windows roll up into a level-2 root)
- **L3** — semantic search over all past messages, top-k after dedup against L1/L2

Truncation order when budget overflows: L3 → old L1 summaries → oldest verbatim turns. Never trim system prompt, the L2 root, or the new user message.

See `C:/Users/QianFan/.claude/plans/nextjs-vercel-hobby-agent-wondrous-flurry.md` for the full design.

## Setup

### 1. Cloudflare
```bash
# auth wrangler once
npx wrangler login

# D1
npx wrangler d1 create shelter-agent
# → copy database_id into wrangler.toml AND set CLOUDFLARE_D1_DATABASE_ID in .env

# Generate an account-level API token with permission: D1 → Edit
# Set CLOUDFLARE_D1_TOKEN and CLOUDFLARE_ACCOUNT_ID
```

In the Cloudflare dashboard:
- **R2 → Create bucket** named e.g. `shelter-attachments`. Add a CORS rule allowing `PUT`, `GET` from your eventual Vercel domain. Generate R2 API tokens (Object Read & Write) → fill `R2_*` env vars.

### 2. Upstash
- Create a **Vector index**: dimensions = 1536 (cl100k_base / `text-embedding-3-small`), metric = `cosine`, region = us-east-1.
- Create a **QStash project**. Copy `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`.

### 3. LLM relay
- Set `CHAT_BASE_URL`, `CHAT_API_KEY`, `CHAT_MODEL`. Make sure the model supports vision if you want to send images.
- Set `EMBED_BASE_URL`, `EMBED_API_KEY`, `EMBED_MODEL`, `EMBED_DIMS`. Same relay is fine if it offers embeddings.

### 4. Local dev
```bash
cp .env.example .env.local
# fill .env.local

pnpm install
pnpm db:apply:remote        # applies drizzle/0000_init.sql to your D1 database

pnpm dev                    # http://localhost:3000
```
Note: with `APP_BASE_URL=http://localhost:3000`, QStash can't reach your machine — summary/embed jobs will fail silently in dev. That's fine for UI/chat development. Test end-to-end on Vercel.

### 5. Deploy to Vercel
- Import the repo on Vercel. Framework: Next.js. Region: **iad1** (close to Upstash + Cloudflare).
- Add **every** variable from `.env.example`. Set `APP_BASE_URL` to your production URL.
- Deploy.

### 6. Smoke test
- Log in with `APP_PASSWORD`.
- Start a new chat. Send 12+ messages.
- Check D1: `SELECT * FROM summaries WHERE conversation_id = '...'` → at least one `level=1` row.
- Check Upstash Vector dashboard → vectors appearing.
- Ask a question that touches old material; check the assistant references it correctly (L3 retrieval working).

## Knobs

Most context-management thresholds are env vars with sensible defaults — see the bottom of `.env.example`.

## Project layout

```
src/
  app/                  pages + route handlers
    api/chat            streaming chat endpoint
    api/jobs/{summarize,embed}   QStash webhook handlers
    api/uploads/{presign,confirm,[id]}   R2 image flow
    c/[id]              chat UI page
  lib/
    ai/                 provider abstraction, context assembly, summarizer
    db/                 Drizzle schema + queries
    storage/r2.ts       R2 client + presign
    vector/upstash.ts   vector helpers
    jobs/               QStash publish + verify
    auth/session.ts     iron-session
drizzle/                D1 migrations (apply with wrangler)
```

## Things deliberately left out (MVP)

- Tool calling / MCP support.
- Cross-conversation RAG (single-conv filter is hardcoded in `context-assembly.ts`; remove the filter to switch to global mode).
- Per-message edit / regenerate / branching.
- Conversation export.
- Observability — `console.log` to Vercel logs only.

## Notes on dependencies

- `@assistant-ui/react` is installed but the MVP UI uses `@ai-sdk/react`'s `useChat` directly with a custom transport. Swapping to assistant-ui's `Thread` component is a future polish step.
- `js-tiktoken` is used as a proxy token estimator for all models. Anthropic / Gemini tokenization differs from `cl100k_base` but the budgeting error is small.
