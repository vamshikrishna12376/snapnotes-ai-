const request = require('supertest');
const { setupTestDb, clearTestDb, teardownTestDb } = require('./helpers');

let app;

async function registerUser(name, email) {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'password123',
  });
  return { token: res.body.data.token, user: res.body.data.user };
}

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

describe('Notes & Attachments API', () => {
  test('rejects unauthenticated access to /api/notes', async () => {
    const res = await request(app).get('/api/notes');
    expect(res.status).toBe(401);
  });

  test('creates, reads, updates, and deletes a note', async () => {
    const { token } = await registerUser('User A', 'usera@example.com');

    const created = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Sprint Plan',
        content: 'Finish Phase 1 endpoints and tests.',
        tags: ['Work', 'work', 'sprint-1'],
      });

    expect(created.status).toBe(201);
    const note = created.body.data.note;
    expect(note.title).toBe('Sprint Plan');
    expect(note.tags).toEqual(['work', 'sprint-1']); // normalized & deduped

    const fetched = await request(app)
      .get(`/api/notes/${note._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.data.note.title).toBe('Sprint Plan');

    const updated = await request(app)
      .put(`/api/notes/${note._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Sprint Plan v2' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.note.title).toBe('Sprint Plan v2');

    const deleted = await request(app)
      .delete(`/api/notes/${note._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.deleted).toBe(true);

    const missing = await request(app)
      .get(`/api/notes/${note._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(missing.status).toBe(404);
  });

  test('user A cannot read, update, or delete user B note (returns 404)', async () => {
    const userA = await registerUser('User A', 'a@example.com');
    const userB = await registerUser('User B', 'b@example.com');

    const created = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ title: 'Secret B Note', content: 'Private content' });

    const noteId = created.body.data.note._id;

    const getRes = await request(app)
      .get(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(getRes.status).toBe(404);

    const putRes = await request(app)
      .put(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ title: 'Hacked' });
    expect(putRes.status).toBe(404);

    const delRes = await request(app)
      .delete(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(delRes.status).toBe(404);
  });

  test('search uses text index and tag filters exact tag', async () => {
    const { token } = await registerUser('Searcher', 'search@example.com');

    await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Azure Cosmos Notes', content: 'MongoDB free tier guide', tags: ['cloud'] });

    await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Grocery List', content: 'Apples, oats, coffee', tags: ['personal'] });

    const searchRes = await request(app)
      .get('/api/notes?search=cosmos')
      .set('Authorization', `Bearer ${token}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.notes).toHaveLength(1);
    expect(searchRes.body.data.notes[0].title).toBe('Azure Cosmos Notes');

    const tagRes = await request(app)
      .get('/api/notes?tag=personal')
      .set('Authorization', `Bearer ${token}`);
    expect(tagRes.status).toBe(200);
    expect(tagRes.body.data.notes).toHaveLength(1);
    expect(tagRes.body.data.notes[0].title).toBe('Grocery List');
  });

  test('paginates notes newest first', async () => {
    const { token } = await registerUser('Pager', 'pager@example.com');

    for (let i = 1; i <= 5; i += 1) {
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: `Note ${i}`, content: `Body ${i}` });
    }

    const page1 = await request(app)
      .get('/api/notes?page=1&limit=2')
      .set('Authorization', `Bearer ${token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.data.notes).toHaveLength(2);
    expect(page1.body.data.total).toBe(5);
    expect(page1.body.data.totalPages).toBe(3);
    expect(page1.body.data.notes[0].title).toBe('Note 5');

    const page3 = await request(app)
      .get('/api/notes?page=3&limit=2')
      .set('Authorization', `Bearer ${token}`);
    expect(page3.status).toBe(200);
    expect(page3.body.data.notes).toHaveLength(1);
    expect(page3.body.data.notes[0].title).toBe('Note 1');
  });

  test('uploads valid png, deletes attachment, and rejects bad file types', async () => {
    const { token } = await registerUser('Uploader', 'up@example.com');

    const created = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Attachment Test' });
    const noteId = created.body.data.note._id;

    // Valid PNG upload
    const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const uploadRes = await request(app)
      .post(`/api/notes/${noteId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', pngBuffer, { filename: 'diagram.png', contentType: 'image/png' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.data.note.attachments).toHaveLength(1);
    const att = uploadRes.body.data.note.attachments[0];
    expect(att.filename).toBe('diagram.png');
    expect(att.url).toMatch(/^\/uploads\/.+\.png$/);

    // Reject disallowed MIME type / extension
    const badRes = await request(app)
      .post(`/api/notes/${noteId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('not allowed'), {
        filename: 'script.exe',
        contentType: 'application/x-msdownload',
      });
    expect(badRes.status).toBe(400);
    expect(badRes.body.error).toMatch(/png, jpeg, and pdf/i);

    // Reject spoofed extension with valid MIME type
    const spoofRes = await request(app)
      .post(`/api/notes/${noteId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('spoof'), {
        filename: 'malware.exe',
        contentType: 'image/png',
      });
    expect(spoofRes.status).toBe(400);

    // Delete attachment
    const delAtt = await request(app)
      .delete(`/api/notes/${noteId}/attachments/${att._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delAtt.status).toBe(200);
    expect(delAtt.body.data.note.attachments).toHaveLength(0);
  });
});
