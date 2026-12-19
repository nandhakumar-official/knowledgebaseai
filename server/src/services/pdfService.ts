import pdfParse from 'pdf-parse';
import { AppError } from '../middleware/errorHandler';
import type { IDocumentPage } from '../models/Document';

export interface PdfExtractionResult {
  pageCount: number;
  pages: IDocumentPage[];
}

interface PdfTextItem {
  str: string;
  transform?: number[];
}

interface PdfPageData {
  getTextContent: () => Promise<{ items: PdfTextItem[] }>;
}

export async function extractPdfPages(buffer: Buffer): Promise<PdfExtractionResult> {
  if (!buffer || buffer.length === 0) {
    throw new AppError('Uploaded PDF file is empty', 400, 'EMPTY_PDF');
  }

  const pages: IDocumentPage[] = [];
  let pageNumber = 0;

  let parsed: { numpages: number; text: string };
  try {
    parsed = await pdfParse(buffer, {
      pagerender: async (pageData: PdfPageData) => {
        pageNumber += 1;
        const textContent = await pageData.getTextContent();
        let lastY: number | undefined;
        let pageText = '';

        for (const item of textContent.items) {
          const y = item.transform?.[5];
          if (lastY === undefined || y === undefined || Math.abs(y - lastY) < 2) {
            pageText += item.str;
          } else {
            pageText += `\n${item.str}`;
          }
          if (y !== undefined) {
            lastY = y;
          }
        }

        const cleaned = pageText.replace(/\r\n/g, '\n').trim();
        pages.push({ pageNumber, text: cleaned });
        return cleaned;
      },
    });
  } catch (err) {
    console.error('[pdf] Failed to parse PDF:', err);
    throw new AppError(
      'Could not read the uploaded PDF. Please verify it is a valid, unencrypted PDF file.',
      400,
      'INVALID_PDF',
    );
  }

  const hasText = pages.some((page) => page.text.length > 0);
  if (!hasText) {
    throw new AppError(
      'No extractable text was found in this PDF (scanned image-only PDFs are not supported yet).',
      400,
      'NO_EXTRACTABLE_TEXT',
    );
  }

  return {
    pageCount: parsed.numpages || pages.length,
    pages,
  };
}
