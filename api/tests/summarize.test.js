const request = require('supertest');
const { setupTestDb, clearTestDb, teardownTestDb } = require('./helpers');

let app;
const originalFetch = global.fetch;

function mockOpenAiReply(contents) {
  let callIndex = 0;
  global.fetch = jest.fn(async () => {
    const content = contents[Math.min(callIndex, contents.length - 1)];
    callIndex += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content } }],
      }),
    };
  });
}

async function createUserAndNote(email, noteOverrides = {}) {
  const reg = await request(app).post('/api/auth/register').send({
    name: 'AI Tester',
    email,
    password: 'password123',
  });
  const token = reg.body.data.token;

  const created = await request(app)
    .post('/api/notes')
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: 'Project Kickoff',
      content: 'Agreed to build SnapNotes with Express, MongoDB, Next.js, and Azure Blob Storage.',
      tags: ['project'],
      ...noteOverrides,
    });

  return { token, note: created.body.data.note };
}

beforeAll(async () => {
  await setupTestDb();
  app = require('../src/app');
});

beforeEach(() => {
  process.env.LLM_PROVIDER = 'openai';
  process.env.OPENAI_API_KEY = 'test-fake-openai-key';
  process.env.OPENAI_MODEL = 'gpt-4o-mini';
});

afterEach(async () => {
  global.fetch = originalFetch;
  await clearTestDb();
});

afterAll(async () => {
  global.fetch = originalFetch;
  await teardownTestDb();
});

describe('POST /api/notes/:id/summarize', () => {
  test('parses valid JSON response, saves summary, and merges/dedupes tags', async () => {
    const { token, note } = await createUserAndNote('valid@example.com');
    mockOpenAiReply([
      JSON.stringify({
        summary: 'The team agreed to build SnapNotes using Express, MongoDB, Next.js, and Azure Blob.',
        tags: ['project', 'azure', 'nextjs'],
      }),
    ]);

    const res = await request(app)
      .post(`/api/notes/${note._id}/summarize`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.note.summary).toMatch(/Express, MongoDB/);
    expect(res.body.data.note.tags).toEqual(['project', 'azure', 'nextjs']);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('strips markdown code fences around JSON response', async () => {
    const { token, note } = await createUserAndNote('fenced@example.com');
    mockOpenAiReply([
      '```json\n{"summary":"Short fenced summary.","tags":["notes","summary"]}\n```',
    ]);

    const res = await request(app)
      .post(`/api/notes/${note._id}/summarize`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.note.summary).toBe('Short fenced summary.');
    expect(res.body.data.note.tags).toEqual(['project', 'notes', 'summary']);
  });

  test('retries once when first reply is invalid JSON and succeeds on second', async () => {
    const { token, note } = await createUserAndNote('retry@example.com');
    mockOpenAiReply([
      'Sure! Here is your summary: not valid json at all.',
      '{"summary":"Recovered summary after retry.","tags":["retry","json"]}',
    ]);

    const res = await request(app)
      .post(`/api/notes/${note._id}/summarize`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.note.summary).toBe('Recovered summary after retry.');
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  test('returns 502 if model returns invalid JSON twice', async () => {
    const { token, note } = await createUserAndNote('badtwice@example.com');
    mockOpenAiReply(['still not json', 'also not json']);

    const res = await request(app)
      .post(`/api/notes/${note._id}/summarize`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/invalid response twice/i);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  test('rejects empty note content with 400 without calling the LLM', async () => {
    const { token, note } = await createUserAndNote('empty@example.com', { content: '   ' });
    mockOpenAiReply(['{"summary":"Should not be called.","tags":["nope"]}']);

    const res = await request(app)
      .post(`/api/notes/${note._id}/summarize`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('returns clear 503 error when API key is missing', async () => {
    process.env.OPENAI_API_KEY = '';
    const { token, note } = await createUserAndNote('nokey@example.com');

    const res = await request(app)
      .post(`/api/notes/${note._id}/summarize`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/OPENAI_API_KEY/i);
  });

  test('returns 404 when summarizing another user note', async () => {
    const owner = await createUserAndNote('owner@example.com');
    const other = await createUserAndNote('other@example.com');
    mockOpenAiReply(['{"summary":"Nope.","tags":["nope"]}']);

    const res = await request(app)
      .post(`/api/notes/${owner.note._id}/summarize`)
      .set('Authorization', `Bearer ${other.token}`);

    expect(res.status).toBe(404);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
