/**
 * Правила проверки входящей книги.
 *
 * Контракт BookDesk:
 *   title  — строка, после trim непустая, не длиннее 120 символов;
 *   author — строка, после trim непустая;
 *   status — одно из available / reading / finished, по умолчанию available.
 *
 * Название и автор сохраняются как введены; trim используется только
 * для проверки, что строка не состоит из пробелов.
 */

const ALLOWED_STATUSES = ['available', 'reading', 'finished'];
const TITLE_MAX_LENGTH = 120;
const DEFAULT_STATUS = 'available';

function fail(message) {
  return { ok: false, error: { code: 'VALIDATION_ERROR', message } };
}

/**
 * @param {unknown} input — тело POST /api/books после JSON.parse
 * @returns {{ok: true, value: {title: string, author: string, status: string}}
 *          | {ok: false, error: {code: string, message: string}}}
 */
export function validateBookInput(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return fail('Тело запроса должно быть JSON-объектом.');
  }

  const { title, author, status } = input;

  if (typeof title !== 'string' || title.trim().length === 0) {
    return fail('Поле title обязательно и не может состоять из пробелов.');
  }
  if (title.length > TITLE_MAX_LENGTH) {
    return fail(`Название длиннее ${TITLE_MAX_LENGTH} символов.`);
  }

  if (typeof author !== 'string' || author.trim().length === 0) {
    return fail('Поле author обязательно и не может состоять из пробелов.');
  }

  const resolvedStatus = status === undefined ? DEFAULT_STATUS : status;
  if (typeof resolvedStatus !== 'string' || !ALLOWED_STATUSES.includes(resolvedStatus)) {
    return fail('Статус должен быть одним из: available, reading, finished.');
  }

  return { ok: true, value: { title, author, status: resolvedStatus } };
}

export { ALLOWED_STATUSES, TITLE_MAX_LENGTH, DEFAULT_STATUS };