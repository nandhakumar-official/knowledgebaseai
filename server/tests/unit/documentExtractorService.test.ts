import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { extractDocumentPages } from '../../src/services/documentExtractorService';
import * as geminiService from '../../src/services/geminiService';

jest.mock('../../src/services/geminiService');

const mockedGeminiFile = jest.mocked(geminiService.generateGeminiWithFile);
const mockedGeminiConfigured = jest.mocked(geminiService.isGeminiConfigured);

describe('documentExtractorService', () => {
  beforeEach(() => {
    mockedGeminiConfigured.mockReturnValue(true);
  });

  it('extracts plain text, CSV, JSON, and stripped HTML', async () => {
    const txt = await extractDocumentPages({
      originalname: 'notes.txt',
      mimetype: 'text/plain',
      buffer: Buffer.from('Line one\r\nLine two'),
    });
    expect(txt.pages[0]?.text).toBe('Line one\nLine two');

    const json = await extractDocumentPages({
      originalname: 'config.json',
      mimetype: 'application/json',
      buffer: Buffer.from('{"name":"kb","version":1}'),
    });
    expect(json.pages[0]?.text).toContain('"name": "kb"');

    const html = await extractDocumentPages({
      originalname: 'page.html',
      mimetype: 'text/html',
      buffer: Buffer.from('<html><style>body{}</style><body><h1>Title</h1><p>Hello world</p></body></html>'),
    });
    expect(html.pages[0]?.text).toContain('Title');
    expect(html.pages[0]?.text).toContain('Hello world');
    expect(html.pages[0]?.text).not.toContain('<h1>');
  });

  it('extracts multi-sheet Excel (.xlsx) workbooks sheet by sheet', async () => {
    const wb = new ExcelJS.Workbook();
    const s1 = wb.addWorksheet('Summary');
    s1.addRow(['Metric', 'Value']);
    s1.addRow(['Users', 42]);
    const s2 = wb.addWorksheet('Dates');
    s2.addRow(['Event', 'Date']);
    s2.addRow(['Launch', '2026-12-25']);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());

    const result = await extractDocumentPages({
      originalname: 'report.xlsx',
      mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: buf,
    });

    expect(result.pageCount).toBe(2);
    expect(result.pages[0]?.text).toContain('[Sheet 1: Summary]');
    expect(result.pages[0]?.text).toContain('Users | 42');
    expect(result.pages[1]?.text).toContain('[Sheet 2: Dates]');
    expect(result.pages[1]?.text).toContain('Launch | 2026-12-25');
  });

  it('extracts PowerPoint (.pptx) slides in slide order', async () => {
    const zip = new JSZip();
    zip.file(
      'ppt/slides/slide1.xml',
      '<p:sld><a:t>Welcome Slide</a:t><a:t>Agenda Item 1</a:t></p:sld>',
    );
    zip.file(
      'ppt/slides/slide2.xml',
      '<p:sld><a:t>Architecture &amp; RAG</a:t></p:sld>',
    );
    const buf = Buffer.from(await zip.generateAsync({ type: 'nodebuffer' }));

    const result = await extractDocumentPages({
      originalname: 'deck.pptx',
      mimetype: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      buffer: buf,
    });

    expect(result.pageCount).toBe(2);
    expect(result.pages[0]?.text).toContain('Welcome Slide');
    expect(result.pages[1]?.text).toContain('Architecture & RAG');
  });

  it('uses Gemini multimodal OCR for uploaded images', async () => {
    mockedGeminiFile.mockResolvedValue('Extracted receipt total: $45.00');

    const result = await extractDocumentPages({
      originalname: 'receipt.png',
      mimetype: 'image/png',
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    });

    expect(mockedGeminiFile).toHaveBeenCalledTimes(1);
    expect(result.pages[0]?.text).toBe('Extracted receipt total: $45.00');
  });

  it('rejects opaque binary files with 400 UNSUPPORTED_FILE_TYPE', async () => {
    await expect(
      extractDocumentPages({
        originalname: 'program.exe',
        mimetype: 'application/octet-stream',
        buffer: Buffer.from([0x4d, 0x5a, 0x00, 0x00, 0x03, 0x00, 0x00, 0x00]),
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'UNSUPPORTED_FILE_TYPE',
    });
  });
});
