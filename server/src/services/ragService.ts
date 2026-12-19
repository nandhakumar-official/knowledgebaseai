import mongoose from 'mongoose';
import { KnowledgeDocument } from '../models/Document';
import { Note } from '../models/Note';
import { parseJsonObject } from '../utils/json';
import { getDocumentById } from './documentService';
import { generateGeminiText } from './geminiService';
import { searchUserChunks, type VectorSearchResult } from './vectorSearchService';

export const DEFAULT_MIN_RAG_SCORE = 0.75;

export interface RagCitation {
  sourceType: 'note' | 'document';
  sourceId: string;
  sourceTitle: string;
  pageNumber: number | null;
  score: number;
  excerpt: string;
}

export type RagAnswerKind = 'grounded' | 'conversational' | 'out_of_scope';

export interface RagAnswerResponse {
  answer: string;
  grounded: boolean;
  kind: RagAnswerKind;
  citations: RagCitation[];
  topScore: number;
  searchMode: 'atlas_vector' | 'cosine_fallback';
}

export interface DocumentInsights {
  summary: string;
  keyPoints: Array<{ point: string; pageNumber: number | null }>;
  dates: Array<{ date: string; event: string; pageNumber: number | null }>;
}

function buildExcerpt(text: string): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  return compact.length > 220 ? `${compact.slice(0, 220)}...` : compact;
}

function formatSourcesPrompt(chunks: VectorSearchResult[]): string {
  return chunks
    .map((chunk, index) => {
      const label =
        chunk.sourceType === 'document'
          ? `Document: "${chunk.sourceTitle}", Page ${chunk.pageNumber ?? '?'}`
          : `Note: "${chunk.sourceTitle}"`;
      return `[Source ${index + 1}] (${label})\n${chunk.text}`;
    })
    .join('\n\n---\n\n');
}

const CATALOG_QUERY_REGEX =
  /\b(note|notes|document|documents|pdf|pdfs|file|files|uploaded|knowledge\s*base|summarize|summary|overview|list|all|first|latest|oldest|newest|how many|count|date|time|created)\b/i;

interface CatalogEntry {
  sourceType: 'note' | 'document';
  sourceId: string;
  title: string;
  pageCount?: number;
  createdAt: string;
}

async function getUserKnowledgeCatalog(userId: string): Promise<CatalogEntry[] | null> {
  if (mongoose.connection.readyState !== 1 || !mongoose.Types.ObjectId.isValid(userId)) {
    return null;
  }

  try {
    const [notes, docs] = await Promise.all([
      Note.find({ userId }).sort({ createdAt: 1 }).select('title createdAt').lean(),
      KnowledgeDocument.find({ userId })
        .sort({ createdAt: 1 })
        .select('title pageCount createdAt')
        .lean(),
    ]);

    const entries: CatalogEntry[] = [
      ...notes.map((n) => ({
        sourceType: 'note' as const,
        sourceId: String(n._id),
        title: n.title,
        createdAt: new Date(n.createdAt).toISOString(),
      })),
      ...docs.map((d) => ({
        sourceType: 'document' as const,
        sourceId: String(d._id),
        title: d.title,
        pageCount: d.pageCount,
        createdAt: new Date(d.createdAt).toISOString(),
      })),
    ];

    entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return entries;
  } catch {
    return null;
  }
}

function formatCatalogPrompt(catalog: CatalogEntry[] | null): string {
  if (!catalog || catalog.length === 0) {
    return '';
  }

  const notes = catalog.filter((c) => c.sourceType === 'note');
  const docs = catalog.filter((c) => c.sourceType === 'document');

  const lines = [
    `Knowledge Base Catalog (${notes.length} notes, ${docs.length} PDF documents, ordered oldest to newest):`,
    ...catalog.map((item, idx) => {
      const kind =
        item.sourceType === 'document'
          ? `PDF Document (${item.pageCount ?? '?'} pages)`
          : 'Note';
      return `- #${idx + 1} [${kind}] "${item.title}" (createdAt: ${item.createdAt})`;
    }),
  ];

  return `${lines.join('\n')}\n\n`;
}

function buildCurrentTimeContext(): string {
  const now = new Date();
  return `Current Date & Time: ${now.toLocaleString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  })} (${now.toISOString()})`;
}

export async function askKnowledgeBase(
  userId: string,
  question: string,
  options: { minScore?: number; limit?: number } = {},
): Promise<RagAnswerResponse> {
  const minScore = options.minScore ?? DEFAULT_MIN_RAG_SCORE;
  const limit = options.limit ?? 6;

  const [search, catalog] = await Promise.all([
    searchUserChunks(userId, question, { limit }),
    getUserKnowledgeCatalog(userId),
  ]);

  const topScore = search.results[0]?.score ?? 0;
  const allowCatalogFallback =
    Boolean(catalog && catalog.length > 0) && CATALOG_QUERY_REGEX.test(question);
  const hasRelevantSources =
    search.results.length > 0 && (topScore >= minScore || allowCatalogFallback);

  const filteredChunks = hasRelevantSources
    ? search.results
        .filter((item) => item.score >= Math.max(minScore - 0.04, 0.6))
        .slice(0, 5)
    : [];
  const relevantChunks =
    filteredChunks.length > 0
      ? filteredChunks
      : hasRelevantSources
        ? search.results.slice(0, 3)
        : [];

  const catalogBlock = formatCatalogPrompt(catalog);

  if (!hasRelevantSources) {
    const systemInstruction = [
      'Your name is Buddy. You are a focused KnowledgeBase AI assistant built specifically for the user\'s saved notes and uploaded documents.',
      'No matching note or document chunks were found for this message.',
      'If the user message is a greeting, casual conversation (like hi, hello, good morning, how are you, what is your name, thanks), help/capability question, or asking for today\'s current date/time, reply naturally and warmly as Buddy using Current Date & Time with "mode": "conversational" and "known": true.',
      'Otherwise (for any external trivia, coding, general-knowledge, or unanswered question not in their notes/documents), do NOT say "I don\'t know". Instead, set "mode": "out_of_scope", "known": false, and write a polite, meaningful "answer" explaining that Buddy could not find matching details in their saved notes or uploaded documents and that Buddy is focused specifically on their personal knowledge base.',
      'Return ONLY valid JSON: {"mode": "conversational" | "out_of_scope", "known": boolean, "answer": string}.',
    ].join(' ');

    const prompt = `${buildCurrentTimeContext()}\n${catalogBlock}\nUser message: ${question}`;
    const rawReply = await generateGeminiText(prompt, {
      systemInstruction,
      temperature: 0.35,
      responseMimeType: 'application/json',
    });

    const parsed = parseJsonObject<{
      mode?: RagAnswerKind;
      known?: boolean;
      answer?: string;
    }>(rawReply);

    const answerText = (parsed?.answer ?? rawReply).trim();
    const isConversational =
      parsed?.mode === 'conversational' ||
      (parsed?.known === true && !/couldn['’]t find|focused.*(notes|documents|knowledge base)/i.test(answerText));

    return {
      answer: answerText,
      grounded: false,
      kind: isConversational ? 'conversational' : 'out_of_scope',
      citations: [],
      topScore,
      searchMode: search.mode,
    };
  }

  const systemInstruction = [
    'Your name is Buddy. You are a strict, grounded knowledge-base assistant.',
    'You are specifically built as a focused AI edition for the user\'s saved notes and uploaded documents.',
    'For greetings, casual conversation (including asking your name), or asking today\'s current date/time, reply naturally as Buddy using Current Date & Time with "mode": "conversational", "known": true, "citedSources": [].',
    'For knowledge questions, answer ONLY using facts explicitly stated in the Knowledge Base Catalog and the provided Sources (never use outside knowledge or unstated facts).',
    'If the user asks a broad, overview, inventory, or metadata question about their library (such as "summarize my notes", "what notes or PDFs do I have", "my first note date and time"), answer using the Knowledge Base Catalog and provided Sources with "mode": "grounded", "known": true, and relevant source numbers in "citedSources".',
    'If neither the Knowledge Base Catalog nor the provided Sources contain facts to answer an external/unrelated question, do NOT say "I don\'t know". Instead, set "mode": "out_of_scope", "known": false, "citedSources": [], and write a polite, meaningful "answer" explaining that their saved notes and documents do not contain information on that topic and that Buddy is focused specifically on their personal knowledge base.',
    'Return ONLY valid JSON matching this schema:',
    '{"mode": "grounded" | "conversational" | "out_of_scope", "known": boolean, "answer": string, "citedSources": number[]}',
    'where citedSources is the 1-based list of [Source N] numbers that directly support your answer.',
  ].join(' ');

  const prompt = `${buildCurrentTimeContext()}\n${catalogBlock}Sources:\n\n${formatSourcesPrompt(relevantChunks)}\n\nQuestion: ${question}`;

  const rawReply = await generateGeminiText(prompt, {
    systemInstruction,
    temperature: 0.15,
    responseMimeType: 'application/json',
  });

  const parsed = parseJsonObject<{
    mode?: RagAnswerKind;
    known?: boolean;
    answer?: string;
    citedSources?: number[];
  }>(rawReply);

  if (!parsed || !parsed.answer) {
    const looksOutOfScope = /couldn['’]t find|do not contain|not.*in your.*(notes|documents|knowledge base)/i.test(
      rawReply,
    );
    if (looksOutOfScope) {
      return {
        answer: rawReply.trim(),
        grounded: false,
        kind: 'out_of_scope',
        citations: [],
        topScore,
        searchMode: search.mode,
      };
    }

    return {
      answer: rawReply.trim(),
      grounded: true,
      kind: 'grounded',
      citations: deduplicateCitations(relevantChunks.slice(0, 2)),
      topScore,
      searchMode: search.mode,
    };
  }

  if (parsed.mode === 'conversational') {
    return {
      answer: parsed.answer.trim(),
      grounded: false,
      kind: 'conversational',
      citations: [],
      topScore,
      searchMode: search.mode,
    };
  }

  if (parsed.mode === 'out_of_scope' || parsed.known === false) {
    return {
      answer: parsed.answer.trim(),
      grounded: false,
      kind: 'out_of_scope',
      citations: [],
      topScore,
      searchMode: search.mode,
    };
  }

  const indices = Array.isArray(parsed.citedSources) ? parsed.citedSources : [];
  const selectedChunks = indices
    .map((n) => relevantChunks[n - 1])
    .filter((item): item is VectorSearchResult => Boolean(item));

  const citations = deduplicateCitations(
    selectedChunks.length > 0 ? selectedChunks : relevantChunks.slice(0, 1),
  );

  return {
    answer: parsed.answer.trim(),
    grounded: true,
    kind: 'grounded',
    citations,
    topScore,
    searchMode: search.mode,
  };
}

function deduplicateCitations(chunks: VectorSearchResult[]): RagCitation[] {
  const seen = new Set<string>();
  const citations: RagCitation[] = [];

  for (const chunk of chunks) {
    const key = `${chunk.sourceType}:${chunk.sourceId}:${chunk.pageNumber ?? 'note'}`;
    if (seen.has(key)) continue;
    seen.add(key);

    citations.push({
      sourceType: chunk.sourceType,
      sourceId: chunk.sourceId,
      sourceTitle: chunk.sourceTitle,
      pageNumber: chunk.pageNumber,
      score: chunk.score,
      excerpt: buildExcerpt(chunk.text),
    });
  }

  return citations;
}

export async function extractDocumentInsights(
  userId: string,
  documentId: string,
): Promise<DocumentInsights> {
  const doc = await getDocumentById(userId, documentId);

  const combinedText = doc.pages
    .map((p) => `[Page ${p.pageNumber}]\n${p.text}`)
    .join('\n\n')
    .slice(0, 60_000);

  const systemInstruction = [
    'Extract a concise summary, key points, and important dates from the document.',
    'Only include facts explicitly written in the document text.',
    'Return ONLY valid JSON matching:',
    '{"summary": string, "keyPoints": [{"point": string, "pageNumber": number | null}], "dates": [{"date": string, "event": string, "pageNumber": number | null}]}',
    'If no dates are mentioned, return an empty array for "dates".',
  ].join(' ');

  const prompt = `Document Title: ${doc.title}\n\n${combinedText}`;
  const raw = await generateGeminiText(prompt, {
    systemInstruction,
    temperature: 0.1,
    responseMimeType: 'application/json',
  });

  const parsed = parseJsonObject<Partial<DocumentInsights>>(raw);
  return {
    summary: typeof parsed?.summary === 'string' ? parsed.summary.trim() : raw,
    keyPoints: Array.isArray(parsed?.keyPoints) ? parsed.keyPoints : [],
    dates: Array.isArray(parsed?.dates) ? parsed.dates : [],
  };
}
