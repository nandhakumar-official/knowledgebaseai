import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app';
import { resetAllRateLimiters } from '../../src/middleware/rateLimiter';
import { SiteStats } from '../../src/models/SiteStats';
import { User } from '../../src/models/User';

jest.mock('../../src/models/SiteStats', () => ({
  SiteStats: {
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
  },
}));

jest.mock('../../src/models/User', () => ({
  User: {
    countDocuments: jest.fn(),
  },
}));

const mockedSiteStats = SiteStats as jest.Mocked<typeof SiteStats>;
const mockedUser = User as jest.Mocked<typeof User>;

describe('Site Stats API', () => {
  const app = createApp();
  const originalDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');

  beforeEach(() => {
    jest.clearAllMocks();
    resetAllRateLimiters();
    Object.defineProperty(mongoose.connection, 'readyState', {
      value: 1,
      configurable: true,
    });
  });

  afterAll(() => {
    if (originalDescriptor) {
      Object.defineProperty(mongoose.connection, 'readyState', originalDescriptor);
    }
  });

  it('GET /api/stats returns current visitor and member counts without incrementing', async () => {
    mockedSiteStats.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue({ totalVisits: 25, uniqueVisitors: 12 }),
    } as never);
    mockedUser.countDocuments.mockResolvedValue(4 as never);

    const res = await request(app).get('/api/stats');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      totalVisits: 25,
      uniqueVisitors: 12,
      registeredMembers: 4,
    });
    expect(mockedSiteStats.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('POST /api/stats/visit increments uniqueVisitors and sets kb_vid cookie for first-time visitor', async () => {
    mockedSiteStats.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue({ totalVisits: 1, uniqueVisitors: 1 }),
    } as never);
    mockedUser.countDocuments.mockResolvedValue(3 as never);

    const res = await request(app).post('/api/stats/visit');

    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']?.[0]).toContain('kb_vid=');
    expect(mockedSiteStats.findOneAndUpdate).toHaveBeenCalledWith(
      { key: 'global' },
      { $setOnInsert: { key: 'global' }, $inc: { totalVisits: 1, uniqueVisitors: 1 } },
      { upsert: true, new: true },
    );
    expect(res.body).toEqual({
      totalVisits: 1,
      uniqueVisitors: 1,
      registeredMembers: 3,
    });
  });

  it('POST /api/stats/visit only increments totalVisits when kb_vid cookie is already present', async () => {
    mockedSiteStats.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue({ totalVisits: 2, uniqueVisitors: 1 }),
    } as never);
    mockedUser.countDocuments.mockResolvedValue(3 as never);

    const res = await request(app)
      .post('/api/stats/visit')
      .set('Cookie', ['kb_vid=existing-visitor-123']);

    expect(res.status).toBe(200);
    expect(mockedSiteStats.findOneAndUpdate).toHaveBeenCalledWith(
      { key: 'global' },
      { $setOnInsert: { key: 'global' }, $inc: { totalVisits: 1 } },
      { upsert: true, new: true },
    );
    expect(res.body).toEqual({
      totalVisits: 2,
      uniqueVisitors: 1,
      registeredMembers: 3,
    });
  });
});
