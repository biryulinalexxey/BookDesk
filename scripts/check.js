/**
 * npm run check — синтаксическая проверка JavaScript и данных.
 *
 * Это отдельный, более слабый уровень доказательства, чем npm test:
 * проверяется только то, что файлы разбираются парсером.
 */

import { readdir, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['node_modules', '.git', 'public']);

async function collectJsFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectJsFiles(full)));
    } else if (entry.name.endsWith('.js')) {
      files.push(full);
    }
  }
  return files;
}

const files = (await collectJsFiles(ROOT)).sort();
let failed = 0;

for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    console.log(`ok  ${path.relative(ROOT, file)}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${path.relative(ROOT, file)}`);
    console.error(String(error.stderr ?? error.message));
  }
}

// Серверные модули из public/ проверяем отдельно: они подключаются браузером.
for (const name of ['public/app.js']) {
  const file = path.join(ROOT, name);
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    console.log(`ok  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(String(error.stderr ?? error.message));
  }
}

const dataFile = path.join(ROOT, 'data', 'books.json');
try {
  const parsed = JSON.parse(await readFile(dataFile, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error('ожидался массив книг');
  console.log(`ok  data/books.json (${parsed.length} книги)`);
} catch (error) {
  failed += 1;
  console.error(`FAIL data/books.json: ${error.message}`);
}

if (failed > 0) {
  console.error(`\nПроверка не пройдена: ошибок ${failed}.`);
  process.exit(1);
}

console.log(`\nПроверка пройдена: JS-файлов ${files.length + 1}, данные читаются.`);
console.log('Это не заменяет npm test: поведение проверяют тесты.');