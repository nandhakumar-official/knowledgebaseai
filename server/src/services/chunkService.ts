export interface ChunkSegment {
  text: string;
  pageNumber: number | null;
  chunkIndex: number;
}

export interface ChunkOptions {
  maxChars?: number;
  overlapChars?: number;
}

const DEFAULT_MAX_CHARS = 1000;
const DEFAULT_OVERLAP_CHARS = 150;

function findSplitPoint(text: string, start: number, maxEnd: number): number {
  if (maxEnd >= text.length) {
    return text.length;
  }

  const minBreak = start + Math.floor((maxEnd - start) * 0.5);

  const paragraphBreak = text.lastIndexOf('\n\n', maxEnd);
  if (paragraphBreak >= minBreak) {
    return paragraphBreak + 2;
  }

  const lineBreak = text.lastIndexOf('\n', maxEnd);
  if (lineBreak >= minBreak) {
    return lineBreak + 1;
  }

  const sentenceBreak = Math.max(
    text.lastIndexOf('. ', maxEnd),
    text.lastIndexOf('? ', maxEnd),
    text.lastIndexOf('! ', maxEnd),
  );
  if (sentenceBreak >= minBreak) {
    return sentenceBreak + 2;
  }

  const spaceBreak = text.lastIndexOf(' ', maxEnd);
  if (spaceBreak >= minBreak) {
    return spaceBreak + 1;
  }

  return maxEnd;
}

/**
 * Splits text into overlapping chunks while respecting paragraph/sentence/word boundaries.
 */
export function chunkText(rawText: string, options: ChunkOptions = {}): string[] {
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const overlapChars = options.overlapChars ?? DEFAULT_OVERLAP_CHARS;

  if (maxChars <= 0) {
    throw new Error('maxChars must be a positive integer');
  }
  if (overlapChars < 0 || overlapChars >= maxChars) {
    throw new Error('overlapChars must be >= 0 and less than maxChars');
  }

  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return [];
  }

  if (normalized.length <= maxChars) {
    return [normalized];
  }

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    const maxEnd = Math.min(start + maxChars, normalized.length);
    const end = findSplitPoint(normalized, start, maxEnd);
    const slice = normalized.slice(start, end).trim();

    if (slice.length > 0) {
      chunks.push(slice);
    }

    if (end >= normalized.length) {
      break;
    }

    const nextStart = Math.max(start + 1, end - overlapChars);
    start = nextStart;
  }

  return chunks;
}

export function chunkNote(
  note: { title: string; content: string; tags?: string[]; createdAt?: Date },
  options?: ChunkOptions,
): ChunkSegment[] {
  const tagLine = note.tags && note.tags.length > 0 ? `Tags: ${note.tags.join(', ')}\n` : '';
  const dateLine = note.createdAt ? `Date & Time: ${note.createdAt.toISOString()}\n` : '';
  const fullText = `Title: ${note.title}\n${tagLine}${dateLine}\n${note.content}`;
  return chunkText(fullText, options).map((text, chunkIndex) => ({
    text,
    pageNumber: null,
    chunkIndex,
  }));
}

export function chunkDocumentPages(
  pages: Array<{ pageNumber: number; text: string }>,
  options?: ChunkOptions,
): ChunkSegment[] {
  const result: ChunkSegment[] = [];
  for (const page of pages) {
    const pageChunks = chunkText(page.text, options);
    pageChunks.forEach((text, chunkIndex) => {
      result.push({
        text,
        pageNumber: page.pageNumber,
        chunkIndex,
      });
    });
  }
  return result;
}
