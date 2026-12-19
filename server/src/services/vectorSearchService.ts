import mongoose from 'mongoose';
import { env } from '../config/env';
import { Chunk, type ChunkSourceType } from '../models/Chunk';
import { type ChunkSegment } from './chunkService';
import {
  embedQuery,
  embedTexts,
  getExpectedEmbeddingDimensions,
  isEmbeddingsConfigured,
} from './embeddingService';

export interface VectorSearchResult {
  id: string;
  sourceType: ChunkSourceType;
  sourceId: string;
  sourceTitle: string;
  pageNumber: number | null;
  chunkIndex: number;
  text: string;
  score: number;
}

export interface VectorSearchResponse {
  results: VectorSearchResult[];
  mode: 'atlas_vector' | 'cosine_fallback';
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) {
    return 0;
  }
  return dot / denom;
}

/**
 * Matches MongoDB Atlas cosine vectorSearchScore range [0, 1] via (1 + cosine) / 2.
 */
export function normalizedCosineScore(a: number[], b: number[]): number {
  return (1 + cosineSimilarity(a, b)) / 2;
}

export async function deleteSourceChunks(params: {
  userId: string;
  sourceType: ChunkSourceType;
  sourceId: string;
}): Promise<void> {
  await Chunk.deleteMany({
    userId: params.userId,
    sourceType: params.sourceType,
    sourceId: params.sourceId,
  });
}

export async function indexSourceChunks(params: {
  userId: string;
  sourceType: ChunkSourceType;
  sourceId: string;
  sourceTitle: string;
  segments: ChunkSegment[];
}): Promise<{ indexedCount: number }> {
  await deleteSourceChunks({
    userId: params.userId,
    sourceType: params.sourceType,
    sourceId: params.sourceId,
  });

  if (params.segments.length === 0) {
    return { indexedCount: 0 };
  }

  if (!isEmbeddingsConfigured()) {
    console.warn('[vector] GEMINI_API_KEY not configured; skipping chunk embeddings.');
    return { indexedCount: 0 };
  }

  const vectors = await embedTexts(
    params.segments.map((s) => s.text),
    'document',
  );

  const docs = params.segments.map((segment, idx) => ({
    userId: new mongoose.Types.ObjectId(params.userId),
    sourceType: params.sourceType,
    sourceId: new mongoose.Types.ObjectId(params.sourceId),
    sourceTitle: params.sourceTitle,
    pageNumber: segment.pageNumber,
    chunkIndex: segment.chunkIndex,
    text: segment.text,
    embedding: vectors[idx] ?? [],
  }));

  await Chunk.insertMany(docs);
  return { indexedCount: docs.length };
}

export async function ensureVectorSearchIndex(): Promise<{
  status: 'exists' | 'created' | 'unsupported';
  message: string;
}> {
  try {
    const indexes = await Chunk.collection.listSearchIndexes(env.VECTOR_INDEX_NAME).toArray();
    if (indexes.length > 0) {
      return {
        status: 'exists',
        message: `Vector search index "${env.VECTOR_INDEX_NAME}" already exists`,
      };
    }

    await Chunk.collection.createSearchIndex({
      name: env.VECTOR_INDEX_NAME,
      type: 'vectorSearch',
      definition: {
        fields: [
          {
            type: 'vector',
            path: 'embedding',
            numDimensions: getExpectedEmbeddingDimensions(),
            similarity: 'cosine',
          },
          {
            type: 'filter',
            path: 'userId',
          },
        ],
      },
    });

    return {
      status: 'created',
      message: `Created Atlas vector search index "${env.VECTOR_INDEX_NAME}"`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      status: 'unsupported',
      message: `Could not manage Atlas search index programmatically: ${msg}`,
    };
  }
}

async function isAtlasVectorIndexReady(): Promise<boolean> {
  try {
    const indexes = (await Chunk.collection
      .listSearchIndexes(env.VECTOR_INDEX_NAME)
      .toArray()) as Array<{ status?: string; queryable?: boolean }>;
    const idx = indexes[0];
    if (!idx) return false;
    return idx.queryable === true || idx.status === 'READY';
  } catch {
    return false;
  }
}

export async function searchUserChunks(
  userId: string,
  query: string,
  options: { limit?: number; minScore?: number } = {},
): Promise<VectorSearchResponse> {
  const limit = Math.min(Math.max(options.limit ?? 5, 1), 20);
  const minScore = options.minScore ?? 0;

  const queryVector = await embedQuery(query);
  const userObjectId = new mongoose.Types.ObjectId(userId);

  try {
    const atlasResults = await Chunk.aggregate<{
      _id: mongoose.Types.ObjectId;
      sourceType: ChunkSourceType;
      sourceId: mongoose.Types.ObjectId;
      sourceTitle: string;
      pageNumber: number | null;
      chunkIndex: number;
      text: string;
      score: number;
    }>([
      {
        $vectorSearch: {
          index: env.VECTOR_INDEX_NAME,
          path: 'embedding',
          queryVector,
          numCandidates: Math.max(limit * 10, 50),
          limit,
          filter: { userId: userObjectId },
        },
      },
      {
        $project: {
          _id: 1,
          sourceType: 1,
          sourceId: 1,
          sourceTitle: 1,
          pageNumber: 1,
          chunkIndex: 1,
          text: 1,
          score: { $meta: 'vectorSearchScore' },
        },
      },
    ]);

    if (atlasResults.length > 0) {
      return {
        mode: 'atlas_vector',
        results: atlasResults
          .filter((r) => r.score >= minScore)
          .map((r) => ({
            id: String(r._id),
            sourceType: r.sourceType,
            sourceId: String(r.sourceId),
            sourceTitle: r.sourceTitle,
            pageNumber: r.pageNumber ?? null,
            chunkIndex: r.chunkIndex,
            text: r.text,
            score: r.score,
          })),
      };
    }

    const hasUserChunks = await Chunk.exists({ userId: userObjectId });
    if (!hasUserChunks && (await isAtlasVectorIndexReady())) {
      return { mode: 'atlas_vector', results: [] };
    }
  } catch (err) {
    console.warn('[vector] Atlas $vectorSearch unavailable, falling back to cosine scan:', err);
  }

  const userChunks = await Chunk.find({ userId: userObjectId }).lean();
  const scored = userChunks
    .map((chunk) => ({
      id: String(chunk._id),
      sourceType: chunk.sourceType,
      sourceId: String(chunk.sourceId),
      sourceTitle: chunk.sourceTitle,
      pageNumber: chunk.pageNumber ?? null,
      chunkIndex: chunk.chunkIndex,
      text: chunk.text,
      score: normalizedCosineScore(queryVector, chunk.embedding),
    }))
    .filter((item) => item.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return {
    mode: 'cosine_fallback',
    results: scored,
  };
}
