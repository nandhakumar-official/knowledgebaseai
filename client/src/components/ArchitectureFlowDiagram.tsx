import {
  ArrowDown,
  ArrowRight,
  Bot,
  Cpu,
  Database,
  FileSearch,
  Globe,
  HardDrive,
  Layers,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { type ComponentType, useState } from 'react';

type FlowTabId = 'overview' | 'auth' | 'ingestion' | 'rag';

interface ArchitectureNode {
  id: string;
  title: string;
  subtitle: string;
  layer: 'client' | 'gateway' | 'service' | 'external';
  icon: ComponentType<{ className?: string }>;
  summary: string;
  files: string[];
  highlights: string[];
}

interface FlowStep {
  step: string;
  actor: string;
  action: string;
  detail: string;
}

const ARCHITECTURE_NODES: ArchitectureNode[] = [
  {
    id: 'frontend',
    title: 'React + Vite Client',
    subtitle: 'SPA, React Query, Toast & Dark Mode',
    layer: 'client',
    icon: Globe,
    summary:
      'Single-page TypeScript frontend handling protected routes, OAuth/JWT login, master-detail notes, 15 MB storage tracking, AI chat citations, and global toast alerts.',
    files: [
      'client/src/App.tsx',
      'client/src/lib/api.ts',
      'client/src/lib/toast.tsx',
      'client/src/lib/theme.tsx',
    ],
    highlights: [
      'React Query caching + automatic invalidation',
      'Plain-English error & insight toast notifications',
      'Persistent Light/Dark theme switcher',
    ],
  },
  {
    id: 'gateway',
    title: 'Express Security & Rate Limiter',
    subtitle: 'Helmet, CORS, JWT Auth, 5-Tier Rate Limits',
    layer: 'gateway',
    icon: ShieldCheck,
    summary:
      'Protects MongoDB Atlas and Gemini APIs before route execution using per-IP and per-user rate limits, CSRF OAuth state checks, Zod validation, and JWT authentication.',
    files: [
      'server/src/app.ts',
      'server/src/middleware/rateLimiter.ts',
      'server/src/middleware/requireAuth.ts',
      'server/src/middleware/errorHandler.ts',
    ],
    highlights: [
      'globalApiLimiter: 120 req/min per IP',
      'authLimiter: 20 req/15m | aiLimiter: 15 req/min',
      'reindexLimiter: 3 req/15m | writeLimiter: 40 req/5m',
    ],
  },
  {
    id: 'ingestion',
    title: 'Document Ingestion & Chunking',
    subtitle: '15 MB/User Quota + Multi-Format Parser',
    layer: 'service',
    icon: FileSearch,
    summary:
      'Enforces the 15 MB per-user storage cap upfront, extracts page-preserving text from PDF, DOCX, XLSX, PPTX, text, and images, then splits content into overlapping chunks.',
    files: [
      'server/src/services/documentService.ts',
      'server/src/services/documentExtractorService.ts',
      'server/src/services/pdfService.ts',
      'server/src/services/chunkService.ts',
    ],
    highlights: [
      'Checks 15 MB user quota before parsing or AI calls',
      'pdf-parse, mammoth, exceljs, JSZip + Gemini OCR fallback',
      'Preserves page numbers on every chunk for citations',
    ],
  },
  {
    id: 'rag',
    title: 'RAG, Insights & Translation Agents',
    subtitle: 'Grounded Q&A, Key Points, Tamil/Tanglish',
    layer: 'service',
    icon: Bot,
    summary:
      'Embeds user queries, retrieves top matching chunks scoped strictly to req.user.id, grounds answers with citations, extracts key points/dates, and translates notes.',
    files: [
      'server/src/services/ragService.ts',
      'server/src/services/vectorSearchService.ts',
      'server/src/services/translationService.ts',
    ],
    highlights: [
      'Zero cross-user leakage (strict userId filtering)',
      'Answers with clickable note title or document page citations',
      'Out-of-scope detection avoids hallucinated answers',
    ],
  },
  {
    id: 'mcp',
    title: 'MCP Server (stdio)',
    subtitle: 'Exposes search_documents Tool',
    layer: 'service',
    icon: Terminal,
    summary:
      'Standalone Model Context Protocol server allowing external AI assistants (Claude Desktop, Cursor, etc.) to query the exact same MongoDB Atlas retrieval pipeline.',
    files: ['server/src/mcp/server.ts', 'server/src/services/vectorSearchService.ts'],
    highlights: [
      'Runs over stdio via @modelcontextprotocol/sdk',
      'Reuses searchUserChunks retrieval & user scoping',
    ],
  },
  {
    id: 'mongodb',
    title: 'MongoDB Atlas + Vector Search',
    subtitle: 'Users, Notes, Documents, 512d Chunks',
    layer: 'external',
    icon: Database,
    summary:
      'Stores relational user-owned collections plus 512-dimension chunk embeddings indexed under chunk_vector_index with cosine similarity and in-memory fallback.',
    files: [
      'server/src/db/mongo.ts',
      'server/src/models/User.ts',
      'server/src/models/Note.ts',
      'server/src/models/Document.ts',
      'server/src/models/Chunk.ts',
    ],
    highlights: [
      'Atlas M0 free tier compatible ($vectorSearch)',
      'Cascading deletion removes notes, docs, and chunks',
    ],
  },
  {
    id: 'gemini',
    title: 'Google Gemini AI API',
    subtitle: 'gemini-3.5-flash-lite + gemini-embedding-001',
    layer: 'external',
    icon: Sparkles,
    summary:
      'Powers grounded Q&A, key points/dates extraction, Tamil/English/Tanglish translation, scanned-file OCR, and 512-dimensional vector embeddings.',
    files: [
      'server/src/services/geminiService.ts',
      'server/src/services/embeddingService.ts',
    ],
    highlights: [
      'LLM: gemini-3.5-flash-lite (JSON & text modes)',
      'Embeddings: gemini-embedding-001 (512 dimensions)',
      'Protected by aiLimiter + friendly 429/503 error mapping',
    ],
  },
];

const FLOW_TABS: Array<{ id: FlowTabId; label: string; description: string }> = [
  {
    id: 'overview',
    label: 'System Overview',
    description: 'Interactive end-to-end map — click any node below to inspect its source files and limits.',
  },
  {
    id: 'auth',
    label: 'Auth & Rate Limits',
    description: 'How incoming requests are throttled and verified before hitting MongoDB or Google OAuth.',
  },
  {
    id: 'ingestion',
    label: 'Upload & Indexing',
    description: 'How files pass the 15 MB per-user storage quota, get extracted, chunked, and embedded.',
  },
  {
    id: 'rag',
    label: 'RAG & MCP Search',
    description: 'How Ask AI and MCP clients retrieve user-scoped vectors and generate cited answers.',
  },
];

const FLOW_STEPS: Record<Exclude<FlowTabId, 'overview'>, FlowStep[]> = {
  auth: [
    {
      step: '01',
      actor: 'Browser → Express /api/*',
      action: 'Global IP Flood Guard',
      detail: 'globalApiLimiter (120 req/min per IP) rejects floods before auth or database calls.',
    },
    {
      step: '02',
      actor: 'Login / Register / OAuth',
      action: 'Brute-Force Protection',
      detail: 'authLimiter (20 req/15m per IP) guards /api/auth/* routes prior to MongoDB or Google OAuth.',
    },
    {
      step: '03',
      actor: 'authService & requireAuth',
      action: 'JWT Session Verification',
      detail: 'Issues HttpOnly JWT cookie (Google OAuth 2.0 or bcrypt local auth) and loads req.user.',
    },
    {
      step: '04',
      actor: 'MongoDB Atlas',
      action: 'Strict Tenant Isolation',
      detail: 'Every note, document, chunk, and delete query filters strictly by req.user.id.',
    },
  ],
  ingestion: [
    {
      step: '01',
      actor: 'DocumentsPage → /api/documents/upload',
      action: 'Rate Limit + 15 MB Quota Check',
      detail: 'aiLimiter runs before multer; uploadDocumentFile verifies usedBytes + file <= 15 MB upfront.',
    },
    {
      step: '02',
      actor: 'documentExtractorService',
      action: 'Multi-Format Page Extraction',
      detail: 'Parses PDF (pdf-parse), DOCX, XLSX, PPTX, text/CSV/JSON, or runs Gemini Vision OCR on scans/images.',
    },
    {
      step: '03',
      actor: 'chunkService + embeddingService',
      action: 'Chunking & 512d Embeddings',
      detail: 'Splits pages with overlap keeping pageNumber, then batch-embeds via gemini-embedding-001.',
    },
    {
      step: '04',
      actor: 'MongoDB Atlas',
      action: 'Persist Document & Vectors',
      detail: 'Saves KnowledgeDocument metadata/pages and Chunk vectors ready for Atlas $vectorSearch.',
    },
  ],
  rag: [
    {
      step: '01',
      actor: 'AskPage or MCP Client',
      action: 'Query Entry & aiLimiter',
      detail: 'POST /api/ask passes aiLimiter (15 req/min/user); external AI tools call MCP search_documents.',
    },
    {
      step: '02',
      actor: 'vectorSearchService',
      action: 'Embed Query & $vectorSearch',
      detail: 'Embeds question (RETRIEVAL_QUERY) and searches Chunk collection filtered strictly by userId.',
    },
    {
      step: '03',
      actor: 'ragService → Gemini 3.5 Flash-Lite',
      action: 'Grounded Prompt Synthesis',
      detail: 'Sends top ranked chunks + source titles/pages to Gemini with strict grounding & citation rules.',
    },
    {
      step: '04',
      actor: 'React UI / Toast System',
      action: 'Cited Answer or Friendly Error',
      detail: 'Renders clickable source links (Document Page or Note) and surfaces any errors via plain-English toasts.',
    },
  ],
};

function NodeCard({
  node,
  selected,
  onSelect,
}: {
  node: ArchitectureNode;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const Icon = node.icon;
  return (
    <button
      type="button"
      onClick={() => onSelect(node.id)}
      aria-pressed={selected}
      className={`w-full rounded-xl border p-3.5 text-left transition-all ${
        selected
          ? 'border-indigo-500 bg-indigo-50/80 shadow-sm ring-2 ring-indigo-500/20 dark:border-indigo-400 dark:bg-indigo-950/60 dark:ring-indigo-400/25'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/80 dark:hover:border-slate-600 dark:hover:bg-slate-800'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <div
          className={`mt-0.5 rounded-lg p-1.5 ${
            selected
              ? 'bg-indigo-600 text-white dark:bg-indigo-500'
              : 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
          }`}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-slate-900 dark:text-white">{node.title}</p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{node.subtitle}</p>
        </div>
      </div>
    </button>
  );
}

export function ArchitectureFlowDiagram() {
  const [activeTab, setActiveTab] = useState<FlowTabId>('overview');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('gateway');

  const selectedNode =
    ARCHITECTURE_NODES.find((node) => node.id === selectedNodeId) ?? ARCHITECTURE_NODES[0]!;
  const currentTabMeta = FLOW_TABS.find((t) => t.id === activeTab) ?? FLOW_TABS[0]!;

  const clientNode = ARCHITECTURE_NODES.find((n) => n.id === 'frontend')!;
  const gatewayNode = ARCHITECTURE_NODES.find((n) => n.id === 'gateway')!;
  const serviceNodes = ARCHITECTURE_NODES.filter((n) => n.layer === 'service');
  const externalNodes = ARCHITECTURE_NODES.filter((n) => n.layer === 'external');

  return (
    <section
      aria-label="Project Architecture Flow Diagram"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <Layers className="h-3.5 w-3.5" />
            <span>Developer Architecture Map</span>
          </div>
          <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
            Project Architecture & Request Flow Diagram
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            {currentTabMeta.description}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-medium dark:bg-slate-800">
          {FLOW_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 transition-all ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-indigo-600 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'overview' ? (
        <div className="mt-6 space-y-5">
          {/* Tiered Interactive System Flow */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60 sm:p-5">
            <div className="grid items-center gap-3 lg:grid-cols-9">
              {/* Tier 1: Frontend */}
              <div className="lg:col-span-2">
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  1. Client UI
                </p>
                <NodeCard
                  node={clientNode}
                  selected={selectedNodeId === clientNode.id}
                  onSelect={setSelectedNodeId}
                />
              </div>

              <div className="flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 lg:col-span-1">
                <ArrowRight className="hidden h-5 w-5 lg:block" />
                <ArrowDown className="h-5 w-5 lg:hidden" />
                <span className="mt-0.5 text-[10px] font-medium">HTTPS /api</span>
              </div>

              {/* Tier 2: Express Security & Rate Limits */}
              <div className="lg:col-span-2">
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  2. API Guard
                </p>
                <NodeCard
                  node={gatewayNode}
                  selected={selectedNodeId === gatewayNode.id}
                  onSelect={setSelectedNodeId}
                />
              </div>

              <div className="flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 lg:col-span-1">
                <ArrowRight className="hidden h-5 w-5 lg:block" />
                <ArrowDown className="h-5 w-5 lg:hidden" />
                <span className="mt-0.5 text-[10px] font-medium">req.user</span>
              </div>

              {/* Tier 3: Backend Core Services & MCP */}
              <div className="space-y-2.5 lg:col-span-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  3. Core Services & MCP
                </p>
                {serviceNodes.map((node) => (
                  <NodeCard
                    key={node.id}
                    node={node}
                    selected={selectedNodeId === node.id}
                    onSelect={setSelectedNodeId}
                  />
                ))}
              </div>
            </div>

            <div className="my-3 flex items-center justify-center gap-1.5 text-slate-400 dark:text-slate-500">
              <ArrowDown className="h-4 w-4" />
              <span className="text-[10px] font-medium">
                Protected calls after rate limit, auth & 15 MB quota checks
              </span>
              <ArrowDown className="h-4 w-4" />
            </div>

            {/* External Services Row connected below Services */}
            <div className="border-t border-dashed border-slate-300/80 pt-4 dark:border-slate-700/80">
              <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                <HardDrive className="h-3.5 w-3.5" />
                <span>4. Persistent Storage & Third-Party AI APIs (Rate-Limit Protected)</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {externalNodes.map((node) => (
                  <NodeCard
                    key={node.id}
                    node={node}
                    selected={selectedNodeId === node.id}
                    onSelect={setSelectedNodeId}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Selected Node Inspector */}
          <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-900/70 dark:bg-indigo-950/30">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {selectedNode.title}
                  </h3>
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-800 dark:bg-indigo-900/80 dark:text-indigo-200">
                    {selectedNode.layer}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {selectedNode.summary}
                </p>
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Key Source Files
                </p>
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {selectedNode.files.map((file) => (
                    <li
                      key={file}
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      {file}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Controls & Capabilities
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
                  {selectedNode.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FLOW_STEPS[activeTab].map((item) => (
            <div
              key={item.step}
              className="relative flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/60"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white dark:bg-indigo-600">
                    Step {item.step}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                </div>
                <p className="mt-2.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                  {item.actor}
                </p>
                <h3 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {item.action}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.detail}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
