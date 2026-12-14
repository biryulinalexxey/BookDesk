import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEED_FILE = path.join(ROOT, 'data', 'books.json');

/**
 * Сервер на случайном порту с временной копией seed-данных:
 * рабочий data/books.json тесты не трогают.
 */
async function startServer(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'bookdesk-'));
  const dataFile = path.join(dir, 'books.json');
  await copyFile(SEED_FILE, dataFile);

  const server = createServer({ dataFile });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });

  return { base, dataFile };
}

async function countBooks(base) {
  const response = await fetch(`${base}/api/books`);
  assert.equal(response.status, 200);
  const data = await response.json();
  return data.books.length;
}

test('GET /api/books возвращает seed-книги', async (t) => {
  const { base } = await startServer(t);
  const response = await fetch(`${base}/api/books`);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.books.length, 3);
  assert.deepEqual(
    data.books.map((book) => book.id),
    ['book-101', 'book-102', 'book-103'],
  );
});

test('GET /api/books/:id возвращает одну книгу', async (t) => {
  const { base } = await startServer(t);
  const response = await fetch(`${base}/api/books/book-101`);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.book.id, 'book-101');
  assert.equal(data.book.status, 'reading');
});

test('GET несуществующего id даёт 404 NOT_FOUND', async (t) => {
  const { base } = await startServer(t);
  const response = await fetch(`${base}/api/books/book-999`);
  assert.equal(response.status, 404);
  const data = await response.json();
  assert.equal(data.error.code, 'NOT_FOUND');
});

test('POST создаёт книгу: 201 и запись в списке', async (t) => {
  const { base } = await startServer(t);
  const before = await countBooks(base);

  const response = await fetch(`${base}/api/books`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Учебная книга', author: 'Тестовый Автор' }),
  });
  assert.equal(response.status, 201);
  const data = await response.json();
  assert.equal(data.book.title, 'Учебная книга');
  assert.equal(data.book.status, 'available');
  assert.match(data.book.id, /^bk-[0-9a-f]{8}$/);

  assert.equal(await countBooks(base), before + 1);

  const byId = await fetch(`${base}/api/books/${data.book.id}`);
  assert.equal(byId.status, 200);
});

test('POST без автора даёт 400 и не создаёт запись', async (t) => {
  const { base } = await startServer(t);
  const before = await countBooks(base);

  const response = await fetch(`${base}/api/books`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Учебная книга' }),
  });
  assert.equal(response.status, 400);
  const data = await response.json();
  assert.equal(data.error.code, 'VALIDATION_ERROR');

  assert.equal(await countBooks(base), before);
});

test('POST с испорченным JSON даёт 400 INVALID_JSON', async (t) => {
  const { base } = await startServer(t);
  const before = await countBooks(base);

  const response = await fetch(`${base}/api/books`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"title": "Учебная книга", ',
  });
  assert.equal(response.status, 400);
  const data = await response.json();
  assert.equal(data.error.code, 'INVALID_JSON');

  assert.equal(await countBooks(base), before);
});