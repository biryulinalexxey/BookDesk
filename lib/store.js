/**
 * Хранилище книг: один JSON-файл на диске.
 *
 * Ограничения учебной версии: один процесс, без блокировок и без
 * одновременной записи из нескольких процессов. Этого достаточно для
 * группового занятия: каждая группа работает в своей копии проекта.
 */

import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

function newBookId() {
  return `bk-${randomUUID().replace(/-/g, '').slice(0, 8)}`;
}

/**
 * @param {{file: string}} options — путь к JSON-файлу с книгами
 */
export function createStore({ file }) {
  /**
   * Отсутствующий файл — это пустой список.
   * @returns {Promise<Array<object>>}
   */
  async function readAll() {
    try {
      const raw = await readFile(file, 'utf8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        throw Object.assign(new Error('Файл данных должен содержать массив'), {
          code: 'DATA_CORRUPT',
        });
      }
      return parsed;
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  async function writeAll(list) {
    await mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    await writeFile(tmp, `${JSON.stringify(list, null, 2)}\n`, 'utf8');
    await rename(tmp, file);
  }

  /**
   * @param {{title: string, author: string, status: string}} input
   */
  async function create(input) {
    const list = await readAll();
    const book = {
      id: newBookId(),
      title: input.title,
      author: input.author,
      status: input.status,
      createdAt: new Date().toISOString(),
    };
    list.push(book);
    await writeAll(list);
    return book;
  }

  async function findById(id) {
    const list = await readAll();
    return list.find((book) => book.id === id) ?? null;
  }

  return { file, readAll, create, findById };
}