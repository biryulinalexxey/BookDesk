/**
 * API-probe для BookDesk: один запуск — три наблюдения.
 *
 * Печатает число книг ДО, отправляет тело из файла фикстуры,
 * показывает HTTP-статус и book либо error.code, затем число ПОСЛЕ.
 *
 * Использование:
 *   node scripts/api-probe.js fixtures/valid-book.json
 *   node scripts/api-probe.js fixtures/empty-title.json --port 4412
 *
 * Важно: принятый POST — реальный побочный эффект, он добавляет строку.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';

const argv = process.argv.slice(2);

function argValue(name, fallback) {
  const index = argv.indexOf(name);
  return index === -1 ? fallback : argv[index + 1];
}

// Первый аргумент, который не является ни флагом, ни значением --port.
const fixture = argv.filter((arg, index) => {
  if (arg.startsWith('--')) return false;
  return argv[index - 1] !== '--port';
})[0];

if (!fixture) {
  console.error('Использование: node scripts/api-probe.js <файл-фикстуры> [--port 4411]');
  process.exit(1);
}

const port = Number(argValue('--port', '4411'));
const base = `http://127.0.0.1:${port}`;

async function getBooks() {
  const response = await fetch(`${base}/api/books`);
  if (!response.ok) throw new Error(`GET /api/books → ${response.status}`);
  const data = await response.json();
  return data.books;
}

try {
  const before = await getBooks();
  console.log(`GET до:  ${before.length} книг на ${base}`);

  const body = await readFile(fixture, 'utf8');
  const response = await fetch(`${base}/api/books`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  console.log(`POST ${path.basename(fixture)} → ${response.status} ${response.statusText}`);

  const data = await response.json().catch(() => ({}));

  if (response.status === 201 && data.book) {
    console.log(`book: ${data.book.id} | ${data.book.title} | ${data.book.author} | ${data.book.status}`);
  } else {
    console.log(`error.code: ${data?.error?.code ?? '—'} | ${data?.error?.message ?? '—'}`);
  }

  const after = await getBooks();
  console.log(`GET после: ${after.length} книг (изменение: ${after.length - before.length})`);

  if (response.status === 201 && data.book) {
    const created = await fetch(`${base}/api/books/${data.book.id}`);
    const stored = await created.json().catch(() => ({}));
    console.log(`Повторное чтение созданного id: ${created.status} ${stored.book?.id ?? ''}`);
  }
} catch (error) {
  console.error(`Не удалось выполнить проверку: ${error.message}`);
  console.error(`Сервер запущен на ${base}? Остановка своего процесса — Ctrl+C.`);
  process.exit(1);
}