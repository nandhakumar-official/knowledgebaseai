import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';

export type EmbeddingInputType = 'document' | 'query';

const GEMINI_BATCH_SIZE = 64;
const VECTOR_DIMENSIONS = 512;

export function isEmbeddingsConfigured(): boolean {
  return env.GEMINI_API_KEY.trim().length > 0;
}

export function getExpectedEmbeddingDimensions(): number {
  return VECTOR_DIMENSIONS;
}

export async function embedTexts(
  texts: string[],
  inputType: EmbeddingInputType,
): Promise<number[][]> {
  if (texts.length === 0) {
    return [];
  }

  if (!isEmbeddingsConfigured()) {
    throw new AppError(
      'GEMINI_API_KEY is not configured in .env',
      503,
      'EMBEDDINGS_UNCONFIGURED',
    );
  }

  const taskType = inputType === 'query' ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT';
  const model = env.GEMINI_EMBEDDING_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  const allEmbeddings: number[][] = [];

  for (let i = 0; i < texts.length; i += GEMINI_BATCH_SIZE) {
    const batch = texts.slice(i, i + GEMINI_BATCH_SIZE);
    const requests = batch.map((text) => ({
      model: `models/${model}`,
      content: { parts: [{ text }] },
      taskType,
      outputDimensionality: VECTOR_DIMENSIONS,
    }));

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (err) {
      console.error('[embeddings] Network or timeout error:', err);
      throw new AppError(
        'The embedding service took too long or could not be reached. Please try again shortly.',
        504,
        'EMBEDDING_TIMEOUT',
      );
    }

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[embeddings] API error (${response.status}):`, errorText);
      const status = response.status === 429 ? 429 : 502;
      const friendlyMessage =
        response.status === 429
          ? 'Embedding rate limit reached. Please wait a few seconds and try again.'
          : 'Could not index document embeddings right now. Please try again shortly.';
      throw new AppError(friendlyMessage, status, 'EMBEDDING_API_ERROR');
    }

    const payload = (await response.json()) as { embeddings?: Array<{ values?: number[] }> };
    if (!payload.embeddings || payload.embeddings.length !== batch.length) {
      throw new AppError(
        'Gemini returned an unexpected embedding response',
        502,
        'EMBEDDING_API_ERROR',
      );
    }

    for (const item of payload.embeddings) {
      allEmbeddings.push(item.values ?? []);
    }
  }

  return allEmbeddings;
}

export async function embedQuery(query: string): Promise<number[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new AppError('Query text cannot be empty', 400, 'VALIDATION_ERROR');
  }

  const [vector] = await embedTexts([trimmed], 'query');
  if (!vector) {
    throw new AppError('Failed to generate query embedding', 502, 'EMBEDDING_API_ERROR');
  }
  return vector;
}
