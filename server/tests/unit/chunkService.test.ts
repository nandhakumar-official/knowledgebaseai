import { chunkDocumentPages, chunkNote, chunkText } from '../../src/services/chunkService';

describe('chunkService', () => {
  it('returns empty array for empty or whitespace text', () => {
    expect(chunkText('')).toEqual([]);
    expect(chunkText('   \n\t  ')).toEqual([]);
  });

  it('keeps short text in a single chunk', () => {
    const result = chunkText('Short note about TypeScript.', { maxChars: 200, overlapChars: 30 });
    expect(result).toEqual(['Short note about TypeScript.']);
  });

  it('splits long text into overlapping chunks without dropping content', () => {
    const sentences = Array.from({ length: 20 }, (_, i) => `Sentence ${i + 1} has useful facts.`);
    const fullText = sentences.join(' ');
    const chunks = chunkText(fullText, { maxChars: 140, overlapChars: 30 });

    expect(chunks.length).toBeGreaterThan(3);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(140);
    }
    expect(chunks[0]).toContain('Sentence 1');
    expect(chunks[chunks.length - 1]).toContain('Sentence 20');
  });

  it('throws on invalid chunk options', () => {
    expect(() => chunkText('hello', { maxChars: 0 })).toThrow();
    expect(() => chunkText('hello', { maxChars: 100, overlapChars: 100 })).toThrow();
  });

  it('chunks notes with title, tags, date metadata, and null pageNumber', () => {
    const createdAt = new Date('2026-12-18T10:00:00.000Z');
    const segments = chunkNote({
      title: 'System Design',
      content: 'Use Atlas Vector Search with per-user filtering.',
      tags: ['architecture', 'rag'],
      createdAt,
    });

    expect(segments.length).toBe(1);
    expect(segments[0]?.pageNumber).toBeNull();
    expect(segments[0]?.chunkIndex).toBe(0);
    expect(segments[0]?.text).toContain('Title: System Design');
    expect(segments[0]?.text).toContain('Tags: architecture, rag');
    expect(segments[0]?.text).toContain('2026-12-18T10:00:00.000Z');
  });

  it('preserves exact page numbers when chunking multi-page documents', () => {
    const pageOneText = Array.from({ length: 12 }, (_, i) => `Page one sentence ${i + 1}.`).join(' ');
    const segments = chunkDocumentPages(
      [
        { pageNumber: 1, text: pageOneText },
        { pageNumber: 2, text: '   ' },
        { pageNumber: 3, text: 'Page three summary.' },
      ],
      { maxChars: 120, overlapChars: 20 },
    );

    const p1 = segments.filter((s) => s.pageNumber === 1);
    const p2 = segments.filter((s) => s.pageNumber === 2);
    const p3 = segments.filter((s) => s.pageNumber === 3);

    expect(p1.length).toBeGreaterThan(1);
    expect(p2).toHaveLength(0);
    expect(p3).toHaveLength(1);
    expect(p3[0]?.text).toBe('Page three summary.');
  });
});
