import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../../src/app';
import { KnowledgeDocument } from '../../src/models/Document';
import { User } from '../../src/models/User';
import { signAuthToken } from '../../src/services/authService';
import * as vectorSearchService from '../../src/services/vectorSearchService';

jest.mock('../../src/models/User', () => ({
  User: { findById: jest.fn() },
}));
jest.mock('../../src/models/Document', () => ({
  KnowledgeDocument: {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    findOneAndDelete: jest.fn(),
  },
}));
jest.mock('../../src/services/vectorSearchService');

const USER_ID = '507f1f77bcf86cd799439011';
const DOC_ID = '507f1f77bcf86cd799439033';

describe('Documents Upload API', () => {
  const app = createApp();
  const token = signAuthToken(USER_ID);
  const samplePdfPath = path.resolve(__dirname, '../../../node_modules/pdf-parse/test/data/04-valid.pdf');

  beforeEach(() => {
    jest.clearAllMocks();
    (KnowledgeDocument.find as jest.Mock).mockResolvedValue([]);
    (User.findById as jest.Mock).mockResolvedValue({
      _id: USER_ID,
      name: 'Doc User',
      email: 'doc@example.com',
      authProvider: 'local',
      createdAt: new Date('2026-12-18T00:00:00.000Z'),
    });
    jest.mocked(vectorSearchService.indexSourceChunks).mockResolvedValue({ indexedCount: 5 });
    jest.mocked(vectorSearchService.deleteSourceChunks).mockResolvedValue();
  });

  it('rejects unsupported binary file uploads with 400', async () => {
    const res = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from([0x4d, 0x5a, 0x00, 0x00, 0x03, 0x00]), {
        filename: 'app.exe',
        contentType: 'application/octet-stream',
      });

    expect(res.status).toBe(400);
  });

  it('POST /api/documents/upload extracts plain text (.txt) and indexes chunks', async () => {
    const now = new Date('2026-12-18T00:00:00.000Z');
    (KnowledgeDocument.create as jest.Mock).mockImplementation(async (doc) => ({
      _id: DOC_ID,
      ...doc,
      createdAt: now,
      updatedAt: now,
    }));

    const res = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('Meeting notes from December 19'), {
        filename: 'meeting-notes.txt',
        contentType: 'text/plain',
      });

    expect(res.status).toBe(201);
    expect(res.body.document.title).toBe('meeting-notes');
    expect(res.body.document.pages[0]?.text).toBe('Meeting notes from December 19');
  });

  it('POST /api/documents/upload extracts pages via pdf-parse and indexes chunks', async () => {
    const pdfBuffer = fs.readFileSync(samplePdfPath);
    const now = new Date('2026-12-18T00:00:00.000Z');

    (KnowledgeDocument.create as jest.Mock).mockImplementation(async (doc) => ({
      _id: DOC_ID,
      ...doc,
      createdAt: now,
      updatedAt: now,
    }));

    const res = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${token}`)
      .field('title', 'Sample Reference')
      .attach('file', pdfBuffer, {
        filename: 'sample.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(201);
    expect(res.body.document.title).toBe('Sample Reference');
    expect(res.body.document.pageCount).toBe(5);
    expect(res.body.document.pages).toHaveLength(5);
    expect(vectorSearchService.indexSourceChunks).toHaveBeenCalledTimes(1);
  });

  it('DELETE /api/documents/:id deletes document and removes its chunks', async () => {
    (KnowledgeDocument.findOneAndDelete as jest.Mock).mockResolvedValue({ _id: DOC_ID });

    const res = await request(app)
      .delete(`/api/documents/${DOC_ID}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(vectorSearchService.deleteSourceChunks).toHaveBeenCalledWith({
      userId: USER_ID,
      sourceType: 'document',
      sourceId: DOC_ID,
    });
  });

  it('rejects uploads with 413 once user reaches the 15 MB storage limit and allows upload after deletion', async () => {
    (KnowledgeDocument.find as jest.Mock).mockResolvedValue([
      { sizeBytes: 14 * 1024 * 1024 },
      { sizeBytes: 1024 * 1024 },
    ]);

    const blocked = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('New file exceeding 15 MB quota'), {
        filename: 'extra.txt',
        contentType: 'text/plain',
      });

    expect(blocked.status).toBe(413);
    expect(blocked.body.error.code).toBe('STORAGE_LIMIT_EXCEEDED');
    expect(blocked.body.error.message).toMatch(/15\.0 MB of 15 MB used/i);
    expect(blocked.body.error.message).toMatch(/remove an existing document/i);
    expect(KnowledgeDocument.create).not.toHaveBeenCalled();
    expect(vectorSearchService.indexSourceChunks).not.toHaveBeenCalled();

    // Simulate user deleting the 1 MB document so space drops to 14 MB
    (KnowledgeDocument.findOneAndDelete as jest.Mock).mockResolvedValue({ _id: DOC_ID });
    const deleted = await request(app)
      .delete(`/api/documents/${DOC_ID}`)
      .set('Authorization', `Bearer ${token}`);
    expect(deleted.status).toBe(200);

    (KnowledgeDocument.find as jest.Mock).mockResolvedValue([{ sizeBytes: 14 * 1024 * 1024 }]);
    const now = new Date('2026-12-18T00:00:00.000Z');
    (KnowledgeDocument.create as jest.Mock).mockImplementation(async (doc) => ({
      _id: DOC_ID,
      ...doc,
      createdAt: now,
      updatedAt: now,
    }));

    const allowed = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('New document fits within 15 MB'), {
        filename: 'fits.txt',
        contentType: 'text/plain',
      });

    expect(allowed.status).toBe(201);
    expect(allowed.body.document.title).toBe('fits');
  });
});
