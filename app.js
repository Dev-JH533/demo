const form = document.getElementById('todo-form');
const input = document.getElementById('todo-input');
const list = document.getElementById('todo-list');
const remaining = document.getElementById('remaining');
const clearDoneBtn = document.getElementById('clear-done-btn');

let todos = JSON.parse(localStorage.getItem('todos') || '[]');

function save() {
  localStorage.setItem('todos', JSON.stringify(todos));
}

function render() {
  list.innerHTML = '';
  todos.forEach(todo => {
    const li = document.createElement('li');
    if (todo.done) li.classList.add('done');

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = todo.done;
    check.addEventListener('change', () => {
      todo.done = check.checked;
      save();
      render();
    });

    const text = document.createElement('span');
    text.textContent = todo.text;

    const del = document.createElement('button');
    del.className = 'delete';
    del.textContent = '✕';
    del.setAttribute('aria-label', '삭제');
    del.addEventListener('click', () => {
      todos = todos.filter(t => t.id !== todo.id);
      save();
      render();
    });

    li.append(check, text, del);
    list.appendChild(li);
  });

  const left = todos.filter(t => !t.done).length;
  remaining.textContent = `남은 할 일: ${left}개`;
  clearDoneBtn.disabled = left === todos.length;
}

clearDoneBtn.addEventListener('click', () => {
  todos = todos.filter(t => !t.done);
  save();
  render();
});

const copyBtn = document.getElementById('copy-btn');

function showCopyResult(message) {
  copyBtn.textContent = message;
  setTimeout(() => { copyBtn.textContent = '목록 복사'; }, 1500);
}

function fallbackCopy(text) {
  const area = document.createElement('textarea');
  area.value = text;
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand('copy');
  area.remove();
  return ok;
}

copyBtn.addEventListener('click', async () => {
  if (todos.length === 0) {
    showCopyResult('복사할 항목 없음');
    return;
  }
  const text = todos.map(t => `${t.done ? '☑' : '☐'} ${t.text}`).join('\n');
  try {
    await navigator.clipboard.writeText(text);
    showCopyResult('복사됨!');
  } catch {
    showCopyResult(fallbackCopy(text) ? '복사됨!' : '복사 실패');
  }
});

form.addEventListener('submit', e => {
  e.preventDefault();
  const value = input.value.trim();
  if (!value) return;
  todos.push({ id: Date.now(), text: value, done: false });
  input.value = '';
  save();
  render();
});

render();
