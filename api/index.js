/**
 * BookDesk на Vercel: тонкий адаптер к тому же серверу, что запускается локально.
 *
 * Зачем он нужен. Vercel запускает не процесс, а функцию: вызывает
 * `export default function handler(req, res)`. Наш `server.js` — обычный
 * Node-сервер: он создаёт сервер через `http.createServer`, но ничего не
 * экспортирует, поэтому Vercel падает с FUNCTION_INVOCATION_FAILED (500).
 *
 * Что делает адаптер: берёт у созданного сервера его функцию-обработчик
 * (`server.listeners('request')[0]`) и отдаёт её Vercel как handler.
 * Тот же разбор маршрутов, та же статика, те же ответы и коды, что и локально.
 *
 * `server.js` и `lib/*` при этом не меняются — патчи задач, число проверок и
 * материалы занятия остаются прежними.
 *
 * Локальная проверка адаптера (без Vercel):
 *   node api/index.js --port 4415
 * затем в другом терминале:
 *   node scripts/api-probe.js fixtures/valid-book.json --port 4415
 */

import http from 'node:http';
import { access, copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BUNDLED_DATA = path.join(ROOT, 'data', 'books.json');

// На Vercel файловая система развёрнутого кода только для чтения.
// Единственное записываемое место — /tmp, поэтому данные переезжают туда.
const RUNTIME_DIR = '/tmp/bookdesk';
const RUNTIME_DATA = path.join(RUNTIME_DIR, 'books.json');

const onVercel = Boolean(process.env.VERCEL);

/**
 * Локально — обычный файл данных в проекте.
 * На Vercel — копия в /tmp: создание книги и смена статуса сохраняются,
 * но только до перезапуска функции.
 */
async function resolveDataFile() {
  if (!onVercel) return BUNDLED_DATA;

  await mkdir(RUNTIME_DIR, { recursive: true });
  try {
    await access(RUNTIME_DATA);
  } catch {
    try {
      await copyFile(BUNDLED_DATA, RUNTIME_DATA);
    } catch {
      // Данных в комплекте нет — сервер начнёт с пустого списка.
    }
  }
  return RUNTIME_DATA;
}

let handlerPromise = null;

function getHandler() {
  if (!handlerPromise) {
    handlerPromise = resolveDataFile().then((dataFile) => {
      const server = createServer({ dataFile });
      const handle = server.listeners('request')[0];
      if (typeof handle !== 'function') {
        throw new Error('Не удалось получить обработчик из server.js');
      }
      return handle;
    });
  }
  return handlerPromise;
}

/** Точка входа для Vercel. */
export default async function handler(req, res) {
  const handle = await getHandler();
  await handle(req, res);
}

/* Локальный запуск для проверки адаптера: node api/index.js --port 4415 */
const isDirectRun = process.argv[1] === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const portIndex = process.argv.indexOf('--port');
  const port = portIndex === -1 ? 4415 : Number(process.argv[portIndex + 1]);
  http
    .createServer((req, res) => {
      handler(req, res).catch((error) => {
        console.error('Необработанная ошибка:', error);
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        }
        res.end();
      });
    })
    .listen(port, '127.0.0.1', () => {
      console.log(`BookDesk (адаптер Vercel) слушает http://127.0.0.1:${port}`);
      console.log(`Данные: ${onVercel ? RUNTIME_DATA : BUNDLED_DATA}`);
    });
}
