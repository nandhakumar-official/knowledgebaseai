import request from 'supertest';
import { createApp } from '../../src/app';
import { Note } from '../../src/models/Note';
import { User } from '../../src/models/User';
import { signAuthToken } from '../../src/services/authService';
import * as vectorSearchService from '../../src/services/vectorSearchService';

jest.mock('../../src/models/User', () => ({
  User: { findById: jest.fn() },
}));
jest.mock('../../src/models/Note', () => ({
  Note: {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    findOneAndDelete: jest.fn(),
  },
}));
jest.mock('../../src/services/vectorSearchService');

const USER_ID = '507f1f77bcf86cd799439011';
const NOTE_ID = '507f1f77bcf86cd799439022';

describe('Notes API', () => {
  const app = createApp();
  const token = signAuthToken(USER_ID);

  beforeEach(() => {
    (User.findById as jest.Mock).mockResolvedValue({
      _id: USER_ID,
      name: 'Test User',
      email: 'test@example.com',
      authProvider: 'local',
      createdAt: new Date('2026-12-18T00:00:00.000Z'),
    });
    jest.mocked(vectorSearchService.indexSourceChunks).mockResolvedValue({ indexedCount: 1 });
    jest.mocked(vectorSearchService.deleteSourceChunks).mockResolvedValue();
  });

  it('requires authentication on /api/notes', async () => {
    const res = await request(app).get('/api/notes');
    expect(res.status).toBe(401);
  });

  it('POST /api/notes validates input and creates note with normalized tags', async () => {
    const invalid = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: '', content: '' });
    expect(invalid.status).toBe(400);

    const now = new Date('2026-12-18T00:00:00.000Z');
    (Note.create as jest.Mock).mockResolvedValue({
      _id: NOTE_ID,
      userId: USER_ID,
      title: 'Design Notes',
      content: 'Use TypeScript across client and server.',
      tags: ['typescript', 'mern'],
      createdAt: now,
      updatedAt: now,
    });

    const res = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Design Notes',
        content: 'Use TypeScript across client and server.',
        tags: ['TypeScript', 'MERN', 'typescript'],
      });

    expect(res.status).toBe(201);
    expect(res.body.note.tags).toEqual(['typescript', 'mern']);
    expect(vectorSearchService.indexSourceChunks).toHaveBeenCalledTimes(1);
  });

  it('GET /api/notes lists user notes sorted by updatedAt', async () => {
    const now = new Date('2026-12-18T00:00:00.000Z');
    const sortMock = jest.fn().mockResolvedValue([
      {
        _id: NOTE_ID,
        title: 'Design Notes',
        content: 'Body',
        tags: [],
        createdAt: now,
        updatedAt: now,
      },
    ]);
    (Note.find as jest.Mock).mockReturnValue({ sort: sortMock });

    const res = await request(app)
      .get('/api/notes')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.notes).toHaveLength(1);
    expect(Note.find).toHaveBeenCalledWith({ userId: USER_ID });
  });

  it('PATCH /api/notes/:id returns 404 when note does not belong to user', async () => {
    (Note.findOne as jest.Mock).mockResolvedValue(null);

    const res = await request(app)
      .patch(`/api/notes/${NOTE_ID}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Updated' });

    expect(res.status).toBe(404);
  });

  it('DELETE /api/notes/:id deletes note and removes chunks', async () => {
    (Note.findOneAndDelete as jest.Mock).mockResolvedValue({ _id: NOTE_ID });

    const res = await request(app)
      .delete(`/api/notes/${NOTE_ID}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(vectorSearchService.deleteSourceChunks).toHaveBeenCalledWith({
      userId: USER_ID,
      sourceType: 'note',
      sourceId: NOTE_ID,
    });
  });
});
