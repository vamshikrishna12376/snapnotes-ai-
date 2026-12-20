const request = require('supertest');
const { setupTestDb, clearTestDb, teardownTestDb } = require('./helpers');

let app;

beforeAll(async () => {
  await setupTestDb();
  app = require('../src/app');
});

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await teardownTestDb();
});

describe('Health & Auth API', () => {
  test('GET /api/health returns 200 and connected status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database).toBe('connected');
  });

  test('POST /api/auth/register creates a user and returns a JWT', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Ada Lovelace',
      email: 'ADA@Example.com',
      password: 'password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.email).toBe('ada@example.com');
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  test('POST /api/auth/register rejects duplicate email with 409', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'password123',
    });

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Ada Again',
      email: 'ADA@example.com',
      password: 'password123',
    });

    expect(dup.status).toBe(409);
    expect(dup.body.error).toMatch(/already exists/i);
  });

  test('POST /api/auth/register validates input with zod (400)', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: 'short',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });

  test('POST /api/auth/login succeeds with valid credentials', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Grace Hopper',
      email: 'grace@example.com',
      password: 'strongpassword',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'grace@example.com',
      password: 'strongpassword',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.email).toBe('grace@example.com');
  });

  test('POST /api/auth/login fails with wrong password (401)', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Grace Hopper',
      email: 'grace@example.com',
      password: 'strongpassword',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'grace@example.com',
      password: 'wrongpassword',
    });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid email or password/i);
  });

  test('GET /api/auth/me rejects missing token (401)', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error).toBeTruthy();
  });

  test('GET /api/auth/me returns the logged-in user', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Linus Torvalds',
      email: 'linus@example.com',
      password: 'password123',
    });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.data.token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('linus@example.com');
  });
});
