import request from 'supertest';
import { createApp } from '../../src/app';
import { Chunk } from '../../src/models/Chunk';
import { KnowledgeDocument } from '../../src/models/Document';
import { Note } from '../../src/models/Note';
import { User } from '../../src/models/User';
import { signAuthToken } from '../../src/services/authService';

jest.mock('../../src/models/User', () => ({
  User: {
    findOne: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    findByIdAndDelete: jest.fn(),
  },
}));
jest.mock('../../src/models/Note', () => ({
  Note: { deleteMany: jest.fn() },
}));
jest.mock('../../src/models/Document', () => ({
  KnowledgeDocument: { deleteMany: jest.fn() },
}));
jest.mock('../../src/models/Chunk', () => ({
  Chunk: { deleteMany: jest.fn() },
}));

const mockedUser = User as jest.Mocked<typeof User>;

describe('Auth & Health API', () => {
  const app = createApp();

  it('GET /api/health returns service status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('mern-rag-mcp-server');
  });

  it('GET /api/auth/providers returns available auth providers', async () => {
    const res = await request(app).get('/api/auth/providers');
    expect(res.status).toBe(200);
    expect(res.body.local).toBe(true);
    expect(typeof res.body.google).toBe('boolean');
  });

  it('POST /api/auth/register creates a user, sets cookie, and returns JWT', async () => {
    mockedUser.findOne.mockResolvedValue(null);
    mockedUser.create.mockResolvedValue({
      _id: '507f1f77bcf86cd799439011',
      name: 'Alex Rivera',
      email: 'alex@example.com',
      authProvider: 'local',
      createdAt: new Date('2026-12-18T00:00:00.000Z'),
    } as never);

    const res = await request(app).post('/api/auth/register').send({
      name: 'Alex Rivera',
      email: 'alex@example.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe('alex@example.com');
    expect(res.headers['set-cookie']?.[0]).toContain('token=');
  });

  it('POST /api/auth/register rejects duplicate email with 409', async () => {
    mockedUser.findOne.mockResolvedValue({ _id: 'existing' } as never);

    const res = await request(app).post('/api/auth/register').send({
      name: 'Alex Rivera',
      email: 'alex@example.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(409);
  });

  it('GET /api/auth/me returns 401 when unauthenticated and 200 with valid Bearer JWT', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    mockedUser.findById.mockResolvedValue({
      _id: '507f1f77bcf86cd799439011',
      name: 'Alex Rivera',
      email: 'alex@example.com',
      authProvider: 'local',
      createdAt: new Date('2026-12-18T00:00:00.000Z'),
    } as never);

    const token = signAuthToken('507f1f77bcf86cd799439011');
    const auth = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(auth.status).toBe(200);
    expect(auth.body.user.email).toBe('alex@example.com');
  });

  it('POST /api/auth/register rejects weak passwords with 400', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Alex Rivera',
      email: 'alex@example.com',
      password: 'weak',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/uppercase|8 characters/i);
  });

  it('POST /api/auth/logout clears auth cookie', async () => {
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(res.headers['set-cookie']?.[0]).toContain('token=;');
  });

  it('DELETE /api/auth/account deletes user data, account, and clears cookie', async () => {
    mockedUser.findById.mockResolvedValue({
      _id: '507f1f77bcf86cd799439011',
      name: 'Alex Rivera',
      email: 'alex@example.com',
      authProvider: 'local',
      createdAt: new Date('2026-12-18T00:00:00.000Z'),
    } as never);
    mockedUser.findByIdAndDelete.mockResolvedValue({ _id: '507f1f77bcf86cd799439011' } as never);
    (Chunk.deleteMany as jest.Mock).mockResolvedValue({ deletedCount: 2 });
    (Note.deleteMany as jest.Mock).mockResolvedValue({ deletedCount: 1 });
    (KnowledgeDocument.deleteMany as jest.Mock).mockResolvedValue({ deletedCount: 1 });

    const token = signAuthToken('507f1f77bcf86cd799439011');
    const res = await request(app)
      .delete('/api/auth/account')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(Chunk.deleteMany).toHaveBeenCalledWith({ userId: '507f1f77bcf86cd799439011' });
    expect(Note.deleteMany).toHaveBeenCalledWith({ userId: '507f1f77bcf86cd799439011' });
    expect(KnowledgeDocument.deleteMany).toHaveBeenCalledWith({
      userId: '507f1f77bcf86cd799439011',
    });
    expect(res.headers['set-cookie']?.[0]).toContain('token=;');
  });
});
