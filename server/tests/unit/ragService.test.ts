import { askKnowledgeBase, extractDocumentInsights } from '../../src/services/ragService';
import * as vectorSearchService from '../../src/services/vectorSearchService';
import * as geminiService from '../../src/services/geminiService';
import * as documentService from '../../src/services/documentService';

jest.mock('../../src/services/vectorSearchService');
jest.mock('../../src/services/geminiService');
jest.mock('../../src/services/documentService');

const mockedSearch = jest.mocked(vectorSearchService.searchUserChunks);
const mockedGemini = jest.mocked(geminiService.generateGeminiText);
const mockedGetDoc = jest.mocked(documentService.getDocumentById);

describe('ragService', () => {
  it('routes general greetings and today date queries through Gemini AI dynamically', async () => {
    mockedSearch.mockResolvedValue({ mode: 'atlas_vector', results: [] });
    mockedGemini.mockResolvedValueOnce(
      JSON.stringify({
        mode: 'conversational',
        known: true,
        answer: 'Good morning! How can I help with your notes today?',
      }),
    );

    const hi = await askKnowledgeBase('user-1', 'Good morning friend!');
    expect(hi.kind).toBe('conversational');
    expect(hi.answer).toContain('Good morning!');
    expect(mockedGemini).toHaveBeenCalledTimes(1);

    mockedGemini.mockResolvedValueOnce(
      JSON.stringify({
        mode: 'conversational',
        known: true,
        answer: 'Today is Saturday, December 19, 2026.',
      }),
    );

    const today = await askKnowledgeBase('user-1', "What is today's date?");
    expect(today.kind).toBe('conversational');
    expect(today.answer).toContain('December 19, 2026');
    expect(mockedGemini).toHaveBeenCalledTimes(2);
  });

  it('asks Gemini for a meaningful out-of-scope message when top score is below threshold', async () => {
    mockedSearch.mockResolvedValue({
      mode: 'atlas_vector',
      results: [
        {
          id: 'c1',
          sourceType: 'note',
          sourceId: 'n1',
          sourceTitle: 'Unrelated Note',
          pageNumber: null,
          chunkIndex: 0,
          text: 'Groceries list: milk and bread.',
          score: 0.62,
        },
      ],
    });
    mockedGemini.mockResolvedValueOnce(
      JSON.stringify({
        mode: 'out_of_scope',
        known: false,
        answer:
          'No matching information was found in your saved notes or uploaded PDFs. This assistant is specifically built for your personal knowledge base.',
      }),
    );

    const result = await askKnowledgeBase('user-1', 'What is the capital of Mars?');

    expect(result.grounded).toBe(false);
    expect(result.kind).toBe('out_of_scope');
    expect(result.answer).toMatch(/saved notes or uploaded PDFs/i);
    expect(result.citations).toEqual([]);
    expect(mockedGemini).toHaveBeenCalledTimes(1);
  });

  it('returns grounded answer and deduplicated citations when chunks match', async () => {
    mockedSearch.mockResolvedValue({
      mode: 'atlas_vector',
      results: [
        {
          id: 'c1',
          sourceType: 'document',
          sourceId: 'doc-1',
          sourceTitle: 'Architecture Spec',
          pageNumber: 3,
          chunkIndex: 0,
          text: 'Database backups run daily at 02:00 UTC with 30-day retention.',
          score: 0.89,
        },
        {
          id: 'c2',
          sourceType: 'document',
          sourceId: 'doc-1',
          sourceTitle: 'Architecture Spec',
          pageNumber: 3,
          chunkIndex: 1,
          text: 'Backups are encrypted at rest.',
          score: 0.85,
        },
      ],
    });

    mockedGemini.mockResolvedValue(
      JSON.stringify({
        mode: 'grounded',
        known: true,
        answer: 'Backups run daily at 02:00 UTC and are retained for 30 days.',
        citedSources: [1, 2],
      }),
    );

    const result = await askKnowledgeBase('user-1', 'How often do backups run?');

    expect(result.grounded).toBe(true);
    expect(result.answer).toContain('02:00 UTC');
    expect(result.citations).toHaveLength(1);
    expect(result.citations[0]).toMatchObject({
      sourceType: 'document',
      sourceTitle: 'Architecture Spec',
      pageNumber: 3,
    });
  });

  it('returns an out-of-scope message with zero citations if Gemini reports known: false', async () => {
    mockedSearch.mockResolvedValue({
      mode: 'cosine_fallback',
      results: [
        {
          id: 'c1',
          sourceType: 'note',
          sourceId: 'n1',
          sourceTitle: 'Project Plan',
          pageNumber: null,
          chunkIndex: 0,
          text: 'The sprint ends next Friday.',
          score: 0.82,
        },
      ],
    });

    mockedGemini.mockResolvedValue(
      JSON.stringify({
        mode: 'out_of_scope',
        known: false,
        answer:
          'Your saved notes and PDF documents do not contain information about that topic.',
        citedSources: [],
      }),
    );

    const result = await askKnowledgeBase('user-1', 'What is the CEO salary?');

    expect(result.grounded).toBe(false);
    expect(result.answer).toMatch(/do not contain information/i);
    expect(result.citations).toEqual([]);
  });

  it('extracts structured summary, key points, and dates from a document', async () => {
    mockedGetDoc.mockResolvedValue({
      id: 'doc-1',
      title: 'Release Schedule',
      filename: 'release.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2048,
      pageCount: 2,
      preview: 'Phase 1 launch...',
      createdAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
      pages: [
        { pageNumber: 1, text: 'Beta launch is scheduled for January 15, 2027.' },
        { pageNumber: 2, text: 'All API endpoints require JWT auth.' },
      ],
    });

    mockedGemini.mockResolvedValue(
      JSON.stringify({
        summary: 'Outlines beta launch timeline and API auth rules.',
        keyPoints: [{ point: 'All API endpoints require JWT auth.', pageNumber: 2 }],
        dates: [{ date: 'January 15, 2027', event: 'Beta launch', pageNumber: 1 }],
      }),
    );

    const insights = await extractDocumentInsights('user-1', 'doc-1');
    expect(insights.summary).toContain('beta launch');
    expect(insights.keyPoints[0]?.pageNumber).toBe(2);
    expect(insights.dates[0]?.date).toBe('January 15, 2027');
  });
});
