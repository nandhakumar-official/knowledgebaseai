import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Bot,
  Cpu,
  Database,
  ExternalLink,
  Eye,
  FileSearch,
  Github,
  Globe,
  Languages,
  Linkedin,
  Lock,
  Mail,
  Terminal,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ArchitectureFlowDiagram } from '../components/ArchitectureFlowDiagram';
import { fetchSiteStats, recordSiteVisit } from '../lib/api';
import { useAuth } from '../lib/auth';

const CREATOR_PROFILE = {
  name: 'NandhaKumar Chinnasami',
  initials: 'NC',
  role: 'Full-Stack MERN & AI Developer',
  tagline:
    'Built KnowledgeBase AI from start to end with Google Antigravity using only prompts—turning natural-language ideas into a production-ready TypeScript MERN app to master how AI agents work inside real knowledge-based web applications.',
  email: 'nandhakumarchinnasami@gmail.com',
  githubUrl: 'https://github.com/nandhakumar-official',
  repoUrl: 'https://github.com/nandhakumar-official/knowledgebaseai',
  linkedinUrl: 'https://www.linkedin.com/in/nandhakumar-chinnasami/',
  portfolioUrl: 'https://nandhakumar-dev.vercel.app/',
};

const TECH_STACK = [
  'React 19 + TypeScript',
  'Vite + Tailwind CSS',
  'React Query + Router',
  'Node.js + Express',
  'MongoDB Atlas Vector Search',
  'Google Gemini AI',
  'OAuth 2.0 + JWT',
  'MCP Server (stdio)',
  'Jest + Vitest + Playwright',
];

const ARCHITECTURE_PILLARS = [
  {
    icon: Lock,
    title: 'OAuth 2.0 & JWT Security',
    color: 'bg-emerald-50 text-emerald-700',
    description:
      'Google OAuth 2.0 Authorization Code flow with CSRF state validation, bcrypt password hashing with complexity validation, HttpOnly JWT cookies, cascading account deletion, and per-user MongoDB isolation.',
  },
  {
    icon: FileSearch,
    title: 'Multi-Format Ingestion',
    color: 'bg-indigo-50 text-indigo-700',
    description:
      'Extracts structured text from PDFs (page-by-page + Gemini OCR fallback for scans), Word (.docx), Excel (.xlsx), PowerPoint (.pptx), CSV/JSON/HTML/Markdown, and PNG/JPG/WEBP images.',
  },
  {
    icon: Database,
    title: 'MongoDB Atlas Vector Search',
    color: 'bg-amber-50 text-amber-700',
    description:
      'Splits notes and document pages into overlapping boundary-aware chunks, generates 512-dimension Gemini embeddings, and runs per-user $vectorSearch queries with automatic fallback resilience.',
  },
  {
    icon: Bot,
    title: 'Grounded RAG AI Agent',
    color: 'bg-sky-50 text-sky-700',
    description:
      'Pairs semantic chunk retrieval with your Knowledge Base Catalog so the agent answers both detailed questions and broad library summaries with clickable page/note citations—and stays strictly scoped to your content.',
  },
  {
    icon: Languages,
    title: 'Tamil / English / Tanglish AI',
    color: 'bg-purple-50 text-purple-700',
    description:
      'Translates saved notes or custom text across Tamil script, natural English, and romanized Tanglish while preserving dates, structure, and technical terms.',
  },
  {
    icon: Terminal,
    title: 'Model Context Protocol (MCP)',
    color: 'bg-rose-50 text-rose-700',
    description:
      'Exposes the search_documents tool over stdio via @modelcontextprotocol/sdk so external AI clients (Claude Desktop, Cursor, etc.) can query your exact knowledge base.',
  },
];

const VISIT_RECORDED_SESSION_KEY = 'kb_visit_recorded';

export function AboutPage() {
  const { isAuthenticated } = useAuth();

  const statsQuery = useQuery({
    queryKey: ['site-stats'],
    queryFn: async () => {
      try {
        if (window.sessionStorage.getItem(VISIT_RECORDED_SESSION_KEY) === '1') {
          return await fetchSiteStats();
        }
        const stats = await recordSiteVisit();
        window.sessionStorage.setItem(VISIT_RECORDED_SESSION_KEY, '1');
        return stats;
      } catch {
        return await recordSiteVisit();
      }
    },
    staleTime: 60_000,
    retry: 1,
  });

  const stats = statsQuery.data;

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-6 text-white shadow-sm dark:border-slate-800 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-indigo-200">
              <Cpu className="h-3.5 w-3.5" />
              <span>Built End-to-End with Google Antigravity Prompts</span>
            </span>

            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/25 text-lg font-bold tracking-wide text-indigo-100 ring-1 ring-white/20">
                {CREATOR_PROFILE.initials}
              </div>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  {CREATOR_PROFILE.name}
                </h1>
                <p className="text-sm font-medium text-indigo-200">{CREATOR_PROFILE.role}</p>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-slate-200">{CREATOR_PROFILE.tagline}</p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <a
                href={CREATOR_PROFILE.portfolioUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-400"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Portfolio</span>
                <ExternalLink className="h-3 w-3 opacity-80" />
              </a>
              <a
                href={CREATOR_PROFILE.linkedinUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100"
              >
                <Linkedin className="h-3.5 w-3.5 text-sky-700" />
                <span>LinkedIn</span>
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
              <a
                href={CREATOR_PROFILE.githubUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                <Github className="h-3.5 w-3.5" />
                <span>GitHub</span>
                <ExternalLink className="h-3 w-3 opacity-70" />
              </a>
              <a
                href={CREATOR_PROFILE.repoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                <Terminal className="h-3.5 w-3.5" />
                <span>Source Repo</span>
                <ExternalLink className="h-3 w-3 opacity-70" />
              </a>
              <a
                href={`mailto:${CREATOR_PROFILE.email}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>{CREATOR_PROFILE.email}</span>
              </a>
            </div>
          </div>

          {!isAuthenticated && (
            <Link
              to="/login"
              className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-xs transition-colors hover:bg-slate-100"
            >
              Sign In to Try App
            </Link>
          )}
        </div>
      </section>

      <section
        aria-label="Website Visitors and Members"
        className="grid gap-4 sm:grid-cols-3"
      >
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Unique Visitors
            </span>
            <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
              <Eye className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-semibold text-slate-900 dark:text-white">
            {stats ? stats.uniqueVisitors.toLocaleString() : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Unique browsers that explored this app
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Total Visits
            </span>
            <span className="rounded-lg bg-sky-50 p-2 text-sky-600 dark:bg-sky-950/70 dark:text-sky-400">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-semibold text-slate-900 dark:text-white">
            {stats ? stats.totalVisits.toLocaleString() : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Sessions recorded in MongoDB Atlas
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Registered Members
            </span>
            <span className="rounded-lg bg-emerald-50 p-2 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-semibold text-slate-900 dark:text-white">
            {stats ? stats.registeredMembers.toLocaleString() : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Accounts signed up on KnowledgeBase AI
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Built with Antigravity & What It Taught Me About AI Agents
        </h2>
        <div className="mt-3 grid gap-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300 md:grid-cols-2">
          <p>
            I built <strong className="text-slate-900 dark:text-white">KnowledgeBase AI</strong>{' '}
            from start to finish inside <strong className="text-slate-900 dark:text-white">Google Antigravity</strong>{' '}
            using only prompts—iterating through architecture, MongoDB Atlas setup, authentication,
            multi-format file parsing, rate limiting, storage quotas, dark mode, and automated
            testing without writing boilerplate by hand.
          </p>
          <p>
            Building this application taught me how to properly integrate{' '}
            <strong className="text-slate-900 dark:text-white">AI agents in a knowledge-based web app</strong>:
            chunking notes and document pages with source provenance, generating 512-dim embeddings
            for per-user Atlas Vector Search, grounding answers with clickable citations so the
            agent stays faithful to user data, translating across Tamil/English/Tanglish, exposing
            tools via MCP, and protecting external AI APIs with rate limits and clear toast
            feedback.
          </p>
        </div>

        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Tech Stack
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {TECH_STACK.map((tech) => (
              <span
                key={tech}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {tech}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            AI Agents & System Architecture
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            How authentication, ingestion, retrieval, translation, and MCP fit together.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ARCHITECTURE_PILLARS.map(({ icon: Icon, title, color, description }) => (
            <div
              key={title}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className={`inline-flex rounded-lg p-2 ${color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                {title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <ArchitectureFlowDiagram />
    </div>
  );
}
