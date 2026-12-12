function getToken() {
  return localStorage.getItem('journal_token');
}

function getUser() {
  try {
    return JSON.parse(localStorage.getItem('journal_user'));
  } catch {
    return null;
  }
}

function saveAuth(data) {
  localStorage.setItem('journal_token', data.token);
  localStorage.setItem('journal_user', JSON.stringify(data.user));
}

function logout() {
  localStorage.removeItem('journal_token');
  localStorage.removeItem('journal_user');
  window.location.href = '/index.html';
}

function requireAuth() {
  const token = getToken();
  const user = getUser();
  if (!token || !user) {
    window.location.href = '/index.html';
    return null;
  }
  return user;
}

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatAttendance(status) {
  const map = {
    present: '<span class="badge bg-success">Присутствовал</span>',
    absent: '<span class="badge bg-danger">Отсутствовал</span>',
    late: '<span class="badge bg-warning text-dark">Опоздал</span>'
  };
  return map[status] || escapeHtml(status);
}

function formatGrade(grade) {
  if (grade === null || grade === undefined || grade === '') {
    return '<span class="text-muted">—</span>';
  }
  const num = Number(grade);
  let cls = 'bg-primary';
  if (num >= 90) cls = 'bg-success';
  else if (num >= 70) cls = 'bg-info text-dark';
  else if (num < 50) cls = 'bg-danger';
  return `<span class="badge ${cls} fs-6">${num}</span>`;
}

async function apiFetch(url, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));

  if (response.status === 401 && !url.includes('/api/auth/')) {
    logout();
    throw new Error('Сессия истекла');
  }

  if (!response.ok) {
    const details = Array.isArray(data.errors)
      ? data.errors.map(e => e.msg).join('; ')
      : '';
    throw new Error(details ? `${data.message}: ${details}` : (data.message || 'Ошибка запроса'));
  }

  return data;
}

function renderNavbar(activePage) {
  const user = getUser();
  const nav = document.getElementById('navbar-container');
  if (!nav || !user) return;

  const isAdmin = user.role === 'admin';
  const roleBadge = isAdmin
    ? '<span class="badge bg-warning text-dark ms-1">Администратор</span>'
    : '<span class="badge bg-light text-dark ms-1">Студент</span>';

  nav.innerHTML = `
    <nav class="navbar navbar-expand-lg navbar-dark bg-dark mb-4 shadow-sm">
      <div class="container">
        <a class="navbar-brand fw-bold" href="/journal.html">Электронный журнал</a>
        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav">
          <span class="navbar-toggler-icon"></span>
        </button>
        <div class="collapse navbar-collapse" id="mainNav">
          <ul class="navbar-nav me-auto mb-2 mb-lg-0">
            <li class="nav-item">
              <a class="nav-link ${activePage === 'journal' ? 'active' : ''}" href="/journal.html">Журнал группы</a>
            </li>
            ${isAdmin ? `
            <li class="nav-item">
              <a class="nav-link ${activePage === 'form' ? 'active' : ''}" href="/form.html">+ Добавить запись</a>
            </li>` : ''}
            <li class="nav-item">
              <a class="nav-link" href="/api-docs" target="_blank">Swagger API</a>
            </li>
          </ul>
          <div class="d-flex align-items-center gap-3 text-white">
            <span class="small">${escapeHtml(user.full_name)} ${roleBadge}</span>
            <button class="btn btn-outline-light btn-sm" onclick="logout()">Выйти</button>
          </div>
        </div>
      </div>
    </nav>
  `;
}
