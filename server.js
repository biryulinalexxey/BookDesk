/**
 * BookDesk — учебный сервер (неделя 13).
 *
 * Маршруты:
 *   GET  /api/books        → {books: [...]}
 *   GET  /api/books/:id    → {book: {...}} | 404
 *   POST /api/books        → 201 {book: {...}} | 400
 *   остальное              → статика из public/ или 404
 *
 * Запуск: npm start
 *         npm start -- --port 4412 --data-file data/books.json
 */

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBookInput } from './lib/validation.js';
import { createStore } from './lib/store.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const DEFAULT_DATA_FILE = path.join(ROOT, 'data', 'books.json');
const BODY_LIMIT_BYTES = 100_000;
const DEFAULT_PORT = 4411;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, payload) {
  const body = `${JSON.stringify(payload)}\n`;
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function sendError(res, statusCode, code, message) {
  sendJson(res, statusCode, { error: { code, message } });
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > BODY_LIMIT_BYTES) {
      throw Object.assign(new Error('Тело запроса слишком большое'), {
        code: 'BODY_TOO_LARGE',
      });
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function serveStatic(res, staticRoot, pathname) {
  const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
  const resolved = path.resolve(staticRoot, relative);
  // Не выпускаем файлы за пределы public/.
  if (!resolved.startsWith(staticRoot + path.sep)) {
    sendError(res, 404, 'NOT_FOUND', 'Файл не найден.');
    return;
  }
  let content;
  try {
    content = await readFile(resolved);
  } catch {
    sendError(res, 404, 'NOT_FOUND', 'Файл не найден.');
    return;
  }
  const type = MIME_TYPES[path.extname(resolved)] ?? 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': content.length });
  res.end(content);
}

async function handleApi(req, res, store, pathname) {
  const method = req.method ?? 'GET';

  if (method === 'GET' && pathname === '/api/books') {
    const books = await store.readAll();
    sendJson(res, 200, { books });
    return;
  }

  const idMatch = /^\/api\/books\/([^/]+)$/.exec(pathname);
  if (method === 'GET' && idMatch) {
    const book = await store.findById(decodeURIComponent(idMatch[1]));
    if (!book) {
      sendError(res, 404, 'NOT_FOUND', 'Книга с таким id не найдена.');
      return;
    }
    sendJson(res, 200, { book });
    return;
  }

  if (method === 'POST' && pathname === '/api/books') {
    let raw;
    try {
      raw = await readBody(req);
    } catch {
      sendError(res, 413, 'BODY_TOO_LARGE', 'Тело запроса слишком большое.');
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      sendError(res, 400, 'INVALID_JSON', 'Тело запроса не является корректным JSON.');
      return;
    }

    const result = validateBookInput(parsed);
    if (!result.ok) {
      sendError(res, 400, result.error.code, result.error.message);
      return;
    }

    const book = await store.create(result.value);
    sendJson(res, 201, { book });
    return;
  }

  sendError(res, 404, 'NOT_FOUND', 'Такого маршрута нет.');
}

/**
 * Создаёт HTTP-сервер, не начиная слушать порт.
 * @param {{dataFile?: string, publicDir?: string}} [options]
 */
export function createServer({ dataFile = DEFAULT_DATA_FILE, publicDir } = {}) {
  const store = createStore({ file: dataFile });
  const staticRoot = publicDir ?? PUBLIC_DIR;

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname.startsWith('/api/')) {
        await handleApi(req, res, store, url.pathname);
        return;
      }
      await serveStatic(res, staticRoot, url.pathname);
    } catch (error) {
      console.error('Необработанная ошибка:', error);
      if (!res.headersSent) {
        sendError(res, 500, 'INTERNAL_ERROR', 'Внутренняя ошибка сервера.');
      } else {
        res.end();
      }
    }
  });
}

function parseArgs(argv) {
  const options = { port: DEFAULT_PORT, dataFile: DEFAULT_DATA_FILE };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port') {
      options.port = Number(argv[++i]);
    } else if (arg === '--data-file') {
      options.dataFile = path.resolve(process.cwd(), argv[++i]);
    }
  }
  if (!Number.isInteger(options.port) || options.port < 1 || options.port > 65535) {
    console.error('Неверный порт. Пример: npm start -- --port 4412');
    process.exit(1);
  }
  return options;
}

const isDirectRun = process.argv[1] === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const { port, dataFile } = parseArgs(process.argv.slice(2));
  const server = createServer({ dataFile });
  server.listen(port, '127.0.0.1', () => {
    console.log(`BookDesk слушает http://127.0.0.1:${port}`);
    console.log(`Данные: ${dataFile}`);
    console.log('Остановка своего процесса: Ctrl+C');
  });
}