import { AppError } from '../middleware/errorHandler';
import {
  type IDocumentPage,
  KnowledgeDocument,
  type KnowledgeDocumentModel,
} from '../models/Document';
import { assertValidObjectId } from '../utils/validation';
import { chunkDocumentPages } from './chunkService';
import { extractDocumentPages } from './documentExtractorService';
import { deleteSourceChunks, indexSourceChunks } from './vectorSearchService';

export const MAX_USER_DOCUMENT_STORAGE_BYTES = 20 * 1024 * 1024;

export interface PublicDocumentSummary {
  id: string;
  title: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  preview: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicDocumentDetail extends PublicDocumentSummary {
  pages: IDocumentPage[];
}

function buildPreview(pages: IDocumentPage[]): string {
  const firstNonEmpty = pages.find((p) => p.text.trim().length > 0)?.text ?? '';
  const compact = firstNonEmpty.replace(/\s+/g, ' ').trim();
  return compact.length > 180 ? `${compact.slice(0, 180)}...` : compact;
}

export function toPublicDocumentSummary(doc: KnowledgeDocumentModel): PublicDocumentSummary {
  return {
    id: String(doc._id),
    title: doc.title,
    filename: doc.filename,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    pageCount: doc.pageCount,
    preview: buildPreview(doc.pages),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function toPublicDocumentDetail(doc: KnowledgeDocumentModel): PublicDocumentDetail {
  return {
    ...toPublicDocumentSummary(doc),
    pages: doc.pages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
  };
}

function defaultTitleFromFilename(filename: string): string {
  const stripped = filename.replace(/\.[^./\\]+$/, '').trim();
  return stripped || filename || 'Untitled Document';
}

export async function getUserDocumentStorageStats(userId: string): Promise<{
  usedBytes: number;
  limitBytes: number;
}> {
  const docs = (await KnowledgeDocument.find({ userId })) ?? [];
  const usedBytes = docs.reduce(
    (sum, doc) => sum + (typeof doc.sizeBytes === 'number' ? doc.sizeBytes : 0),
    0,
  );
  return {
    usedBytes,
    limitBytes: MAX_USER_DOCUMENT_STORAGE_BYTES,
  };
}

export async function listDocuments(
  userId: string,
  search?: string,
): Promise<PublicDocumentSummary[]> {
  const filter: Record<string, unknown> = { userId };
  const trimmed = search?.trim();
  if (trimmed) {
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ title: regex }, { filename: regex }, { 'pages.text': regex }];
  }

  const docs = await KnowledgeDocument.find(filter).sort({ updatedAt: -1 });
  return docs.map(toPublicDocumentSummary);
}

export async function getDocumentById(
  userId: string,
  documentId: string,
): Promise<PublicDocumentDetail> {
  assertValidObjectId(documentId, 'document');
  const doc = await KnowledgeDocument.findOne({ _id: documentId, userId });
  if (!doc) {
    throw new AppError('Document not found', 404, 'DOCUMENT_NOT_FOUND');
  }
  return toPublicDocumentDetail(doc);
}

export async function uploadDocumentFile(
  userId: string,
  file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  customTitle?: string,
): Promise<PublicDocumentDetail> {
  const incomingBytes = file.size || file.buffer.length;
  const { usedBytes, limitBytes } = await getUserDocumentStorageStats(userId);
  if (usedBytes + incomingBytes > limitBytes) {
    const usedMb = (usedBytes / (1024 * 1024)).toFixed(1);
    throw new AppError(
      `Storage limit reached (${usedMb} MB of 20 MB used). Please remove an existing document to upload a new one.`,
      413,
      'STORAGE_LIMIT_EXCEEDED',
    );
  }

  const extracted = await extractDocumentPages(file);
  const title = customTitle?.trim() || defaultTitleFromFilename(file.originalname);

  const created = await KnowledgeDocument.create({
    userId,
    title: title.slice(0, 200),
    filename: file.originalname.slice(0, 255),
    mimeType: file.mimetype || 'application/octet-stream',
    sizeBytes: incomingBytes,
    pageCount: extracted.pageCount,
    pages: extracted.pages,
  });

  await indexSourceChunks({
    userId,
    sourceType: 'document',
    sourceId: String(created._id),
    sourceTitle: created.title,
    segments: chunkDocumentPages(extracted.pages),
  });

  return toPublicDocumentDetail(created);
}

export const uploadPdfDocument = uploadDocumentFile;

export async function deleteDocument(userId: string, documentId: string): Promise<void> {
  assertValidObjectId(documentId, 'document');
  const deleted = await KnowledgeDocument.findOneAndDelete({ _id: documentId, userId });
  if (!deleted) {
    throw new AppError('Document not found', 404, 'DOCUMENT_NOT_FOUND');
  }

  await deleteSourceChunks({
    userId,
    sourceType: 'document',
    sourceId: documentId,
  });
}

export async function getDocumentsDashboardStats(userId: string): Promise<{
  count: number;
  recent: PublicDocumentSummary[];
}> {
  const [count, recentDocs] = await Promise.all([
    KnowledgeDocument.countDocuments({ userId }),
    KnowledgeDocument.find({ userId }).sort({ updatedAt: -1 }).limit(5),
  ]);
  return {
    count,
    recent: recentDocs.map(toPublicDocumentSummary),
  };
}
