import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBookInput } from '../lib/validation.js';

test('принимает корректную книгу и подставляет статус available', () => {
  const result = validateBookInput({ title: 'Чистый код', author: 'Р. Мартин' });
  assert.equal(result.ok, true);
  assert.deepEqual(result.value, {
    title: 'Чистый код',
    author: 'Р. Мартин',
    status: 'available',
  });
});

test('принимает каждый из трёх статусов', () => {
  for (const status of ['available', 'reading', 'finished']) {
    const result = validateBookInput({ title: 'Учебная книга', author: 'Автор', status });
    assert.equal(result.ok, true);
    assert.equal(result.value.status, status);
  }
});

test('отклоняет пустое название', () => {
  const result = validateBookInput({ title: '', author: 'Автор' });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'VALIDATION_ERROR');
});

test('отклоняет название из одних пробелов', () => {
  const result = validateBookInput({ title: '   ', author: 'Автор' });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'VALIDATION_ERROR');
});

test('отклоняет отсутствующего автора', () => {
  const result = validateBookInput({ title: 'Учебная книга' });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'VALIDATION_ERROR');
});

test('отклоняет неизвестный статус', () => {
  const result = validateBookInput({ title: 'Учебная книга', author: 'Автор', status: 'lost' });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'VALIDATION_ERROR');
});