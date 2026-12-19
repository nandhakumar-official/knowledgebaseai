import path from 'node:path';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { AppError } from '../middleware/errorHandler';
import type { IDocumentPage } from '../models/Document';
import { generateGeminiWithFile, isGeminiConfigured } from './geminiService';
import { extractPdfPages } from './pdfService';

export interface DocumentExtractionResult {
  pageCount: number;
  pages: IDocumentPage[];
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.json',
  '.xml',
  '.yaml',
  '.yml',
  '.log',
  '.ini',
  '.conf',
  '.sql',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.py',
  '.java',
  '.c',
  '.cpp',
  '.h',
  '.css',
  '.scss',
  '.html',
  '.htm',
  '.svg',
]);

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripHtml(html: string): string {
  const withoutBlocks = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const withBreaks = withoutBlocks.replace(/<\/(p|div|li|tr|h[1-6]|br)>/gi, '\n');
  return decodeXmlEntities(withBreaks.replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function looksLikeUtf8Text(buffer: Buffer): boolean {
  const sample = buffer.subarray(0, 4096);
  if (sample.includes(0)) {
    return false;
  }
  const decoded = sample.toString('utf8');
  return !decoded.includes('\uFFFD');
}

function formatCellValue(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text;
    if ('result' in value && value.result !== undefined) return String(value.result);
    if (value instanceof Date) return value.toISOString();
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((r) => r.text).join('');
    }
    return JSON.stringify(value);
  }
  return String(value);
}

async function extractDocx(buffer: Buffer): Promise<DocumentExtractionResult> {
  try {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value.replace(/\r\n/g, '\n').trim();
    if (!text) {
      throw new AppError('No extractable text found in this DOCX file.', 400, 'NO_EXTRACTABLE_TEXT');
    }
    return { pageCount: 1, pages: [{ pageNumber: 1, text }] };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('Could not read the uploaded DOCX file.', 400, 'INVALID_DOCUMENT');
  }
}

async function extractXlsx(buffer: Buffer): Promise<DocumentExtractionResult> {
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as Parameters<ExcelJS.Workbook['xlsx']['load']>[0]);

    const pages: IDocumentPage[] = [];
    workbook.eachSheet((sheet, sheetIndex) => {
      const rows: string[] = [];
      sheet.eachRow((row) => {
        const values = Array.isArray(row.values) ? row.values.slice(1) : [];
        const line = values.map(formatCellValue).join(' | ').trim();
        if (line && line !== '|'.repeat(line.length)) {
          rows.push(line);
        }
      });

      const body = rows.join('\n').trim();
      if (body) {
        pages.push({
          pageNumber: pages.length + 1,
          text: `[Sheet ${sheetIndex}: ${sheet.name}]\n${body}`,
        });
      }
    });

    if (pages.length === 0) {
      throw new AppError('No extractable data found in this Excel workbook.', 400, 'NO_EXTRACTABLE_TEXT');
    }

    return { pageCount: pages.length, pages };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('Could not read the uploaded Excel (.xlsx) file.', 400, 'INVALID_DOCUMENT');
  }
}

async function extractPptx(buffer: Buffer): Promise<DocumentExtractionResult> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const slideNames = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
        const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
        return na - nb;
      });

    const pages: IDocumentPage[] = [];
    for (let i = 0; i < slideNames.length; i += 1) {
      const entry = zip.files[slideNames[i]!];
      if (!entry) continue;
      const xml = await entry.async('string');
      const matches = [...xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)];
      const slideText = matches
        .map((m) => decodeXmlEntities(m[1] ?? '').trim())
        .filter(Boolean)
        .join('\n')
        .trim();

      if (slideText) {
        pages.push({
          pageNumber: pages.length + 1,
          text: `[Slide ${i + 1}]\n${slideText}`,
        });
      }
    }

    if (pages.length === 0) {
      throw new AppError('No extractable text found in this PowerPoint (.pptx) file.', 400, 'NO_EXTRACTABLE_TEXT');
    }

    return { pageCount: pages.length, pages };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('Could not read the uploaded PowerPoint (.pptx) file.', 400, 'INVALID_DOCUMENT');
  }
}

async function extractWithGeminiOcr(
  buffer: Buffer,
  mimeType: string,
  filename: string,
): Promise<DocumentExtractionResult> {
  if (!isGeminiConfigured()) {
    throw new AppError(
      'GEMINI_API_KEY is required to extract text from images or scanned PDFs.',
      400,
      'NO_EXTRACTABLE_TEXT',
    );
  }

  const prompt = [
    `Extract all readable text, headings, tables, and key labels accurately from this file ("${filename}").`,
    'Preserve reading order and line breaks. Output only the extracted text without commentary.',
  ].join(' ');

  const text = await generateGeminiWithFile(
    prompt,
    { mimeType, dataBase64: buffer.toString('base64') },
    { temperature: 0.1 },
  );

  if (!text.trim()) {
    throw new AppError('No readable text could be extracted from this file.', 400, 'NO_EXTRACTABLE_TEXT');
  }

  return { pageCount: 1, pages: [{ pageNumber: 1, text: text.trim() }] };
}

function extractPlainText(buffer: Buffer, ext: string): DocumentExtractionResult {
  const raw = buffer.toString('utf8').replace(/\r\n/g, '\n').trim();
  if (!raw) {
    throw new AppError('Uploaded file is empty.', 400, 'EMPTY_DOCUMENT');
  }

  let text = raw;
  if (ext === '.html' || ext === '.htm') {
    text = stripHtml(raw);
  } else if (ext === '.json') {
    try {
      text = JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      text = raw;
    }
  }

  if (!text.trim()) {
    throw new AppError('No extractable text found in this file.', 400, 'NO_EXTRACTABLE_TEXT');
  }

  return { pageCount: 1, pages: [{ pageNumber: 1, text: text.trim() }] };
}

/**
 * Extracts page-by-page (or sheet/slide-by-slide) text across PDF (including scanned OCR),
 * DOCX, XLSX, PPTX, text/markup/code formats, and images.
 */
export async function extractDocumentPages(file: {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}): Promise<DocumentExtractionResult> {
  if (!file.buffer || file.buffer.length === 0) {
    throw new AppError('Uploaded file is empty', 400, 'EMPTY_DOCUMENT');
  }

  const ext = path.extname(file.originalname).toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (ext === '.pdf' || mime === 'application/pdf') {
    try {
      return await extractPdfPages(file.buffer);
    } catch (err) {
      if (
        err instanceof AppError &&
        err.code === 'NO_EXTRACTABLE_TEXT' &&
        isGeminiConfigured()
      ) {
        return extractWithGeminiOcr(file.buffer, 'application/pdf', file.originalname);
      }
      throw err;
    }
  }

  if (
    ext === '.docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return extractDocx(file.buffer);
  }

  if (
    ext === '.xlsx' ||
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    return extractXlsx(file.buffer);
  }

  if (
    ext === '.pptx' ||
    mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    return extractPptx(file.buffer);
  }

  const imageMime = IMAGE_MIME_BY_EXT[ext] || (mime.startsWith('image/') ? mime : null);
  if (imageMime) {
    return extractWithGeminiOcr(file.buffer, imageMime, file.originalname);
  }

  if (TEXT_EXTENSIONS.has(ext) || mime.startsWith('text/') || mime === 'application/json') {
    return extractPlainText(file.buffer, ext);
  }

  if (looksLikeUtf8Text(file.buffer)) {
    return extractPlainText(file.buffer, ext);
  }

  throw new AppError(
    `Unsupported file format (${ext || mime || 'binary'}). Supported formats: PDF, DOCX, XLSX, PPTX, TXT/MD/CSV/JSON/HTML/YAML/XML, and PNG/JPG/WEBP images.`,
    400,
    'UNSUPPORTED_FILE_TYPE',
  );
}
