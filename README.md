# KnowledgeBase AI — MERN + TypeScript + RAG + MCP

A full-stack TypeScript MERN monolith where users store personal notes and PDF documents, translate notes between **Tamil**, **English**, and **Tanglish**, and ask an AI agent grounded questions with source citations and a clear out-of-scope explanation when a topic isn't in their saved library. Includes a **Model Context Protocol (MCP)** server exposing `search_documents` so external AI clients can query the user's knowledge base.

---

## Architecture

Single monolith (`npm` workspaces) with two packages:

- **`client/`** — React 19, TypeScript, Vite, React Router, TanStack React Query, Tailwind CSS v4
- **`server/`** — Node.js, Express, TypeScript, Mongoose (MongoDB Atlas + Atlas Vector Search), `pdf-parse`, Google OAuth 2.0 + JWT sessions, Gemini API (`gemini-3.5-flash-lite` + `gemini-embedding-001`), and an MCP `stdio` server (`@modelcontextprotocol/sdk`)

```
React (Vite + Tailwind) ──/api──▶ Express (TypeScript) ──▶ MongoDB Atlas (Users, Notes, Documents, Chunks)
                                         │                           ▲
                                         ├── Gemini API (RAG, Insights, Translation, Embeddings)
                                         └── MCP Server (stdio: search_documents) ───────────────┘
```

---

## Features

1. **Authentication (OAuth 2.0 + Email/Password):** Google OAuth 2.0 Authorization Code flow with CSRF `state` validation, bcrypt password auth, `HttpOnly` JWT session cookies, and protected routes.
2. **Dashboard:** Live counts of notes and documents, recent activity feed, and API/MongoDB health indicators.
3. **Notes CRUD:** Create, search, edit, tag, and delete user-owned notes.
4. **PDF Documents:** Upload PDFs (up to 10 MB), extract and inspect text page by page, and extract AI **Key Points & Dates** with page citations.
5. **RAG Agent (`/ask`):**
   - Splits notes and PDF pages into overlapping chunks while preserving `pageNumber`.
   - Embeds chunks (`512` dimensions) into MongoDB `chunks` collection scoped by `userId`.
   - Runs MongoDB Atlas `$vectorSearch` (with automatic cosine fallback during index sync).
   - Answers strictly from retrieved chunks with clickable citations (Document + Page or Note title), or explains that your saved notes and PDFs don't cover that topic when match scores are weak.
6. **Translation (`/translate`):** Translate saved notes or custom text between **English**, **Tamil (தமிழ்)**, and **Tanglish**, with copy and **Save as New Note**.
7. **MCP Server (`search_documents`):** Exposes the same user-scoped vector retrieval over `stdio` for Claude Desktop, Cursor, or any MCP client.

---

## Setup

### 1. Environment Variables
Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Required variables:
- `MONGODB_URI` — MongoDB Atlas connection string
- `JWT_SECRET` — long random string for signing session JWTs
- `GEMINI_API_KEY` — Google AI Studio API key (powers RAG answers, translation, insights, and 512-dim `gemini-embedding-001` vectors)
- `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` — Google Cloud OAuth 2.0 credentials (authorized redirect URI: `http://localhost:5000/api/auth/google/callback`)

### 2. MongoDB Atlas Vector Search Index
On startup, the server automatically checks/creates the `chunk_vector_index` vector search index on the `chunks` collection. If creating manually in MongoDB Atlas UI, use:

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 512,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "userId"
    }
  ]
}
```

### 3. Install & Run Locally

```bash
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000` (`GET /api/health`)

---

## Connecting the MCP Server

Build the project first (`npm run build`), then register `server/dist/mcp/server.js` in your MCP client config:

```json
{
  "mcpServers": {
    "knowledgebase": {
      "command": "node",
      "args": ["c:/Personal Project/server/dist/mcp/server.js"],
      "env": {
        "MCP_USER_EMAIL": "you@example.com"
      }
    }
  }
}
```

Or run directly in dev mode with `npm run mcp`.

---

## Testing

- **Typecheck & Build:**
  ```bash
  npm run typecheck
  npm run build
  ```
- **Unit, API, RAG Evaluation (Jest) & React Component Tests (Vitest):**
  ```bash
  npm test
  ```
  - `server/tests/unit/` — chunking, cosine similarity, RAG grounding & out-of-scope handling
  - `server/tests/api/` — Supertest checks for auth, notes CRUD, and PDF upload/extraction
  - `server/tests/rag-eval/` — curated evaluation questions (`ragEvalSet.json`) verifying citations and out-of-scope rejection
  - `client/src/pages/__tests__/` — React Testing Library tests for Login, Dashboard, Notes, Documents, Translate, and Ask
- **End-to-End Tests (Playwright):**
  ```bash
  npx playwright install chromium
  npm run build
  npm run test:e2e
  ```
  Covers: sign up → create note → upload PDF → ask grounded question & see citation → ask out-of-scope question & see scoped knowledge-base response.

---

## Deployment & CI/CD

- **GitHub Repository:** https://github.com/nandhakumar-official/knowledgebaseai
- **CI/CD (`.github/workflows/ci.yml`):** Automatically runs `npm run typecheck`, `npm run build`, `npm test` (Jest + Vitest), and a Docker build check on every push/PR to `main`, plus an optional `RENDER_DEPLOY_HOOK_URL` trigger on push.
- **Render Blueprint:** Includes [`render.yaml`](render.yaml) for one-click Web Service deployment.

Build and run the production monolith image locally (Express serves the built React app + `/api/*`):

```bash
docker build -t knowledgebase-ai .
docker run -p 5000:5000 --env-file .env knowledgebase-ai
```

---

## Short Demo Video Checklist (2–3 min)

1. **Sign In:** Click **Continue with Google** (OAuth 2.0) and land on the Dashboard showing note/document counts.
2. **Notes & Translation:** Create a note, open **Translate**, convert it from English → Tamil and Tanglish, and save as a new note.
3. **PDF Upload & Insights:** Upload a multi-page PDF on **Documents**, switch pages in the viewer, and click **Key Points & Dates**.
4. **Grounded RAG:** On **Ask**, ask a question from your PDF/note (show the answer + clickable citation with page number), then ask an unrelated question (show the focused knowledge-base out-of-scope response).
5. **MCP Tool:** Trigger `search_documents` from an MCP client (e.g., Cursor/Claude Desktop) and show the same cited chunks returned outside the web app.
