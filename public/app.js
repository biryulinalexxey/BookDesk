const STATUS_LABELS = {
  available: 'На полке',
  reading: 'Читаю',
  finished: 'Прочитана',
};

const form = document.getElementById('book-form');
const titleInput = document.getElementById('title');
const authorInput = document.getElementById('author');
const statusSelect = document.getElementById('status');
const message = document.getElementById('message');
const list = document.getElementById('book-list');

let allBooks = [];

function showMessage(text, kind = 'info') {
  message.textContent = text;
  message.dataset.kind = kind;
}

function renderBooks(books) {
  list.replaceChildren();

  if (books.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'book-empty';
    empty.textContent = 'Книг пока нет.';
    list.append(empty);
    return;
  }

  for (const book of books) {
    const item = document.createElement('li');
    item.className = 'book-item';
    item.dataset.status = book.status;

    const title = document.createElement('span');
    title.className = 'book-title';
    title.textContent = book.title;

    const meta = document.createElement('span');
    meta.className = 'book-meta';
    meta.textContent = `${book.author} · ${STATUS_LABELS[book.status] ?? book.status} · ${book.id}`;

    item.append(title, meta);
    list.append(item);
  }
}

function renderList() {
  renderBooks(allBooks);
}

async function loadBooks() {
  try {
    const response = await fetch('/api/books');
    if (!response.ok) throw new Error(`GET списка вернул ${response.status}`);
    const data = await response.json();
    allBooks = data.books;
    renderList();
  } catch (error) {
    showMessage(`Не удалось загрузить список: ${error.message}`, 'error');
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showMessage('Отправляем книгу…');

  let response;
  try {
    response = await fetch('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: titleInput.value,
        author: authorInput.value,
        status: statusSelect.value,
      }),
    });
  } catch (error) {
    showMessage(`Сервер недоступен: ${error.message}`, 'error');
    return;
  }

  const data = await response.json().catch(() => ({}));

  if (response.status === 201 && data.book) {
    showMessage(`Книга добавлена: ${data.book.id}`, 'success');
    form.reset();
    await loadBooks();
    return;
  }

  const serverMessage = data?.error?.message ?? 'Неизвестная ошибка сервера.';
  const serverCode = data?.error?.code ?? `HTTP ${response.status}`;
  showMessage(`Отклонено (${serverCode}): ${serverMessage}`, 'error');
});

loadBooks();