import request from 'supertest';
import { createApp } from '../../src/app';
import { resetAllRateLimiters } from '../../src/middleware/rateLimiter';
import { Note } from '../../src/models/Note';
import { User } from '../../src/models/User';
import { signAuthToken } from '../../src/services/authService';
import { askKnowledgeBase } from '../../src/services/ragService';
import { ensureVectorSearchIndex } from '../../src/services/vectorSearchService';

jest.mock('../../src/models/User', () => ({
  User: {
    findOne: jest.fn(),
    findById: jest.fn(),
  },
}));

jest.mock('../../src/models/Note', () => ({
  Note: { find: jest.fn() },
}));

jest.mock('../../src/models/Document', () => ({
  KnowledgeDocument: { find: jest.fn() },
}));

jest.mock('../../src/services/ragService', () => ({
  askKnowledgeBase: jest.fn(),
  extractDocumentInsights: jest.fn(),
}));

jest.mock('../../src/services/vectorSearchService', () => ({
  ensureVectorSearchIndex: jest.fn(),
  indexSourceChunks: jest.fn(),
  searchUserChunks: jest.fn(),
}));

const mockedUser = User as jest.Mocked<typeof User>;
const mockedNote = Note as jest.Mocked<typeof Note>;
const mockedAsk = askKnowledgeBase as jest.MockedFunction<typeof askKnowledgeBase>;
const mockedEnsureIndex = ensureVectorSearchIndex as jest.MockedFunction<
  typeof ensureVectorSearchIndex
>;

describe('Backend Rate Limiting', () => {
  const app = createApp();

  beforeEach(() => {
    jest.clearAllMocks();
    resetAllRateLimiters();
  });

  afterEach(() => {
    resetAllRateLimiters();
  });

  it('blocks excessive login attempts before hitting MongoDB', async () => {
    mockedUser.findOne.mockReturnValue({
      select: jest.fn().mockResolvedValue(null),
    } as never);

    for (let i = 0; i < 20; i += 1) {
      const res = await request(app).post('/api/auth/login').send({
        email: 'user@example.com',
        password: 'WrongPassword1!',
      });
      expect(res.status).toBe(401);
      expect(res.headers['ratelimit-limit']).toBe('20');
    }

    expect(mockedUser.findOne).toHaveBeenCalledTimes(20);

    const blocked = await request(app).post('/api/auth/login').send({
      email: 'user@example.com',
      password: 'WrongPassword1!',
    });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(blocked.body.error.message).toMatch(/too many sign-in attempts/i);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(mockedUser.findOne).toHaveBeenCalledTimes(20);
  });

  it('protects Gemini AI routes per user and stops requests before calling Gemini', async () => {
    const userA = '507f1f77bcf86cd799439011';
    const userB = '507f1f77bcf86cd799439022';

    mockedUser.findById.mockImplementation((id) => {
      return Promise.resolve({
        _id: id,
        name: id === userA ? 'User A' : 'User B',
        email: id === userA ? 'a@example.com' : 'b@example.com',
        authProvider: 'local',
        createdAt: new Date(),
      }) as never;
    });

    mockedAsk.mockResolvedValue({
      answer: 'Sample answer',
      grounded: true,
      topScore: 0.9,
      searchMode: 'keyword_fallback',
      citations: [],
    });

    const tokenA = signAuthToken(userA, 'a@example.com');
    const tokenB = signAuthToken(userB, 'b@example.com');

    for (let i = 0; i < 15; i += 1) {
      const res = await request(app)
        .post('/api/ask')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ question: `Question ${i}` });
      expect(res.status).toBe(200);
    }

    expect(mockedAsk).toHaveBeenCalledTimes(15);

    const blockedA = await request(app)
      .post('/api/ask')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ question: 'Question 16' });

    expect(blockedA.status).toBe(429);
    expect(blockedA.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(blockedA.body.error.message).toMatch(/ai requests too quickly/i);
    expect(mockedAsk).toHaveBeenCalledTimes(15);

    const allowedB = await request(app)
      .post('/api/ask')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ question: 'User B question' });

    expect(allowedB.status).toBe(200);
    expect(mockedAsk).toHaveBeenCalledTimes(16);
  });

  it('enforces strict cooldown on /api/search/reindex before hitting Atlas or Gemini', async () => {
    const userId = '507f1f77bcf86cd799439033';
    mockedUser.findById.mockResolvedValue({
      _id: userId,
      name: 'Indexer',
      email: 'idx@example.com',
      authProvider: 'local',
      createdAt: new Date(),
    } as never);
    mockedNote.find.mockResolvedValue([] as never);
    const { KnowledgeDocument } = await import('../../src/models/Document');
    (KnowledgeDocument.find as jest.Mock).mockResolvedValue([]);
    mockedEnsureIndex.mockResolvedValue({ created: false, ready: true, indexName: 'idx' } as never);

    const token = signAuthToken(userId, 'idx@example.com');

    for (let i = 0; i < 3; i += 1) {
      const res = await request(app)
        .post('/api/search/reindex')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
    }

    expect(mockedNote.find).toHaveBeenCalledTimes(3);

    const blocked = await request(app)
      .post('/api/search/reindex')
      .set('Authorization', `Bearer ${token}`);

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(mockedNote.find).toHaveBeenCalledTimes(3);
  });
});
