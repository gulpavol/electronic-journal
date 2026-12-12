const express = require('express');
const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const swaggerUi = require('swagger-ui-express');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_journal_key_2026';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- БАЗА ДАННЫХ SQLITE ---
const db = new Database('journal.db');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS study_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    course INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL,
    full_name TEXT NOT NULL,
    student_code TEXT UNIQUE NOT NULL,
    FOREIGN KEY (group_id) REFERENCES study_groups(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    teacher_id INTEGER NOT NULL,
    FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS journal_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    subject_id INTEGER NOT NULL,
    lesson_date TEXT NOT NULL,
    attendance TEXT NOT NULL,
    grade INTEGER NULL,
    comment TEXT,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
  );
`);

// Наполнение тестовыми данными при первом запуске
const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
if (userCount === 0) {
  const adminHash = bcrypt.hashSync('admin123', 10);
  const studentHash = bcrypt.hashSync('student123', 10);

  const insertUser = db.prepare('INSERT INTO users (email, password_hash, full_name, role) VALUES (?, ?, ?, ?)');
  const adminId = insertUser.run('admin@univ.kz', adminHash, 'Иванов Алексей Сергеевич', 'admin').lastInsertRowid;
  insertUser.run('student@univ.kz', studentHash, 'Смирнов Дмитрий Викторович', 'student');

  const insertGroup = db.prepare('INSERT INTO study_groups (name, course) VALUES (?, ?)');
  const g1 = insertGroup.run('ИС-24-12', 3).lastInsertRowid;
  const g2 = insertGroup.run('ВТ-24-11', 3).lastInsertRowid;

  const insertStudent = db.prepare('INSERT INTO students (group_id, full_name, student_code) VALUES (?, ?, ?)');
  const s1 = insertStudent.run(g1, 'Ахметов Тимур Ерланович', 'ST-2401').lastInsertRowid;
  const s2 = insertStudent.run(g1, 'Волкова Елена Андреевна', 'ST-2402').lastInsertRowid;
  const s3 = insertStudent.run(g1, 'Ким Артур Владимирович', 'ST-2403').lastInsertRowid;
  const s4 = insertStudent.run(g2, 'Нургалиева Алина Маратовна', 'ST-2404').lastInsertRowid;
  const s5 = insertStudent.run(g2, 'Соколов Максим Игоревич', 'ST-2405').lastInsertRowid;

  const insertSubject = db.prepare('INSERT INTO subjects (title, teacher_id) VALUES (?, ?)');
  const sub1 = insertSubject.run('Веб-программирование', adminId).lastInsertRowid;
  const sub2 = insertSubject.run('Базы данных', adminId).lastInsertRowid;
  const sub3 = insertSubject.run('Операционные системы', adminId).lastInsertRowid;

  const insertRecord = db.prepare(
    'INSERT INTO journal_records (student_id, subject_id, lesson_date, attendance, grade, comment) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertRecord.run(s1, sub1, '2026-12-08', 'present', 92, 'Отличная защита лабораторной работы');
  insertRecord.run(s2, sub1, '2026-12-08', 'present', 88, 'Сдано вовремя');
  insertRecord.run(s3, sub1, '2026-12-08', 'absent', null, 'Пропуск без уважительной причины');
  insertRecord.run(s1, sub2, '2026-12-09', 'late', 80, 'Опоздание на 15 минут');
  insertRecord.run(s2, sub2, '2026-12-09', 'present', 95, 'Проектирование ER-схемы без замечаний');
  insertRecord.run(s4, sub3, '2026-12-10', 'present', 85, 'Хороший ответ на практике');
  insertRecord.run(s5, sub3, '2026-12-10', 'absent', null, 'Справка по болезни');
}

// --- MIDDLEWARE ---
function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Требуется авторизация (отсутствует JWT-токен)' });
  }
  const token = header.split(' ')[1];
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ message: 'Недействительный или истёкший токен' });
  }
}

function adminMiddleware(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Доступ запрещён: требуются права администратора' });
  }
  next();
}

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: 'Ошибка валидации данных', errors: errors.array() });
  }
  next();
}

// --- SWAGGER ДОКУМЕНТАЦИЯ ---
const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'API Электронного журнала группы',
    version: '1.0.0',
    description: 'REST API для учёта посещаемости и успеваемости студентов (Вариант 8)'
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
    }
  },
  paths: {
    '/api/auth/register': {
      post: {
        tags: ['Авторизация'],
        summary: 'Регистрация нового пользователя',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password', 'full_name'],
                properties: {
                  email: { type: 'string', example: 'new@univ.kz' },
                  password: { type: 'string', example: '123456' },
                  full_name: { type: 'string', example: 'Петров Пётр Петрович' },
                  role: { type: 'string', enum: ['student', 'admin'], example: 'student' }
                }
              }
            }
          }
        },
        responses: { 201: { description: 'Пользователь создан' }, 400: { description: 'Ошибка валидации или email занят' } }
      }
    },
    '/api/auth/login': {
      post: {
        tags: ['Авторизация'],
        summary: 'Вход в систему и получение JWT',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'admin@univ.kz' },
                  password: { type: 'string', example: 'admin123' }
                }
              }
            }
          }
        },
        responses: { 200: { description: 'Успешный вход' }, 401: { description: 'Неверный логин или пароль' } }
      }
    },
    '/api/journal': {
      get: {
        tags: ['Журнал'],
        summary: 'Получить список записей журнала с фильтрами',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'group_id', in: 'query', schema: { type: 'integer' } },
          { name: 'subject_id', in: 'query', schema: { type: 'integer' } },
          { name: 'lesson_date', in: 'query', schema: { type: 'string', example: '2026-12-08' } }
        ],
        responses: { 200: { description: 'Список записей' }, 401: { description: 'Не авторизован' } }
      },
      post: {
        tags: ['Журнал'],
        summary: 'Добавить запись в журнал (только admin)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['student_id', 'subject_id', 'lesson_date', 'attendance'],
                properties: {
                  student_id: { type: 'integer', example: 1 },
                  subject_id: { type: 'integer', example: 1 },
                  lesson_date: { type: 'string', example: '2026-12-12' },
                  attendance: { type: 'string', enum: ['present', 'absent', 'late'], example: 'present' },
                  grade: { type: 'integer', nullable: true, example: 90 },
                  comment: { type: 'string', example: 'Активная работа на паре' }
                }
              }
            }
          }
        },
        responses: { 201: { description: 'Запись добавлена' }, 400: { description: 'Ошибка валидации' }, 401: { description: 'Не авторизован' } }
      }
    },
    '/api/journal/{id}': {
      get: {
        tags: ['Журнал'],
        summary: 'Получить одну запись по ID',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Данные записи' }, 404: { description: 'Запись не найдена' } }
      },
      put: {
        tags: ['Журнал'],
        summary: 'Обновить запись журнала (только admin)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Запись обновлена' }, 400: { description: 'Ошибка валидации' }, 404: { description: 'Не найдено' } }
      },
      delete: {
        tags: ['Журнал'],
        summary: 'Удалить запись журнала (только admin)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Запись удалена' }, 404: { description: 'Не найдено' } }
      }
    },
    '/api/students': {
      get: {
        tags: ['Справочники'],
        summary: 'Список студентов',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Массив студентов' } }
      }
    },
    '/api/students/{id}': {
      get: {
        tags: ['Справочники'],
        summary: 'Карточка студента со статистикой оценок и посещаемости',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Карточка студента' }, 404: { description: 'Студент не найден' } }
      }
    },
    '/api/groups': {
      get: {
        tags: ['Справочники'],
        summary: 'Список учебных групп',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Массив групп' } }
      }
    },
    '/api/subjects': {
      get: {
        tags: ['Справочники'],
        summary: 'Список дисциплин',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Массив предметов' } }
      }
    }
  }
};

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// --- МАРШРУТЫ АВТОРИЗАЦИИ ---
app.post(
  '/api/auth/register',
  [
    body('email').isEmail().withMessage('Введите корректный email'),
    body('password').isLength({ min: 6 }).withMessage('Пароль должен быть не короче 6 символов'),
    body('full_name').trim().notEmpty().withMessage('Укажите ФИО'),
    body('role').optional().isIn(['student', 'admin']).withMessage('Некорректная роль')
  ],
  handleValidation,
  (req, res) => {
    const { email, password, full_name, role = 'student' } = req.body;
    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (exists) {
      return res.status(400).json({ message: 'Пользователь с таким email уже существует' });
    }
    const hash = bcrypt.hashSync(password, 10);
    const result = db
      .prepare('INSERT INTO users (email, password_hash, full_name, role) VALUES (?, ?, ?, ?)')
      .run(email, hash, full_name, role);

    const token = jwt.sign({ id: result.lastInsertRowid, email, role, full_name }, JWT_SECRET, { expiresIn: '24h' });
    res.status(201).json({
      message: 'Регистрация прошла успешно',
      token,
      user: { id: result.lastInsertRowid, email, full_name, role }
    });
  }
);

app.post(
  '/api/auth/login',
  [
    body('email').isEmail().withMessage('Некорректный email'),
    body('password').notEmpty().withMessage('Введите пароль')
  ],
  handleValidation,
  (req, res) => {
    const { email, password } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ message: 'Неверный email или пароль' });
    }
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, full_name: user.full_name },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    res.status(200).json({
      token,
      user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role }
    });
  }
);

// --- СПРАВОЧНИКИ ---
app.get('/api/groups', authMiddleware, (req, res) => {
  res.json(db.prepare('SELECT * FROM study_groups ORDER BY name').all());
});

app.get('/api/subjects', authMiddleware, (req, res) => {
  res.json(db.prepare('SELECT * FROM subjects ORDER BY title').all());
});

app.get('/api/students', authMiddleware, (req, res) => {
  const rows = db.prepare(`
    SELECT s.*, g.name AS group_name
    FROM students s
    JOIN study_groups g ON s.group_id = g.id
    ORDER BY g.name, s.full_name
  `).all();
  res.json(rows);
});

app.get('/api/students/:id', authMiddleware, (req, res) => {
  const student = db.prepare(`
    SELECT s.*, g.name AS group_name, g.course
    FROM students s
    JOIN study_groups g ON s.group_id = g.id
    WHERE s.id = ?
  `).get(req.params.id);

  if (!student) return res.status(404).json({ message: 'Студент не найден' });

  const records = db.prepare(`
    SELECT jr.*, sub.title AS subject_title
    FROM journal_records jr
    JOIN subjects sub ON jr.subject_id = sub.id
    WHERE jr.student_id = ?
    ORDER BY jr.lesson_date DESC
  `).all(req.params.id);

  const graded = records.filter(r => r.grade !== null);
  const avgGrade = graded.length ? (graded.reduce((sum, r) => sum + r.grade, 0) / graded.length).toFixed(1) : null;
  const presentCount = records.filter(r => r.attendance === 'present' || r.attendance === 'late').length;
  const attendanceRate = records.length ? Math.round((presentCount / records.length) * 100) : 100;

  res.json({ student, stats: { totalRecords: records.length, avgGrade, attendanceRate }, records });
});

// --- CRUD ЖУРНАЛА ---
app.get('/api/journal', authMiddleware, (req, res) => {
  const { group_id, subject_id, lesson_date } = req.query;
  let sql = `
    SELECT jr.*, s.full_name AS student_name, s.student_code, g.id AS group_id, g.name AS group_name, sub.title AS subject_title
    FROM journal_records jr
    JOIN students s ON jr.student_id = s.id
    JOIN study_groups g ON s.group_id = g.id
    JOIN subjects sub ON jr.subject_id = sub.id
    WHERE 1=1
  `;
  const params = [];
  if (group_id) { sql += ' AND g.id = ?'; params.push(group_id); }
  if (subject_id) { sql += ' AND sub.id = ?'; params.push(subject_id); }
  if (lesson_date) { sql += ' AND jr.lesson_date = ?'; params.push(lesson_date); }
  sql += ' ORDER BY jr.lesson_date DESC, jr.id DESC';

  res.json(db.prepare(sql).all(...params));
});

app.get('/api/journal/:id', authMiddleware, (req, res) => {
  const record = db.prepare(`
    SELECT jr.*, s.full_name AS student_name, s.student_code, g.name AS group_name, sub.title AS subject_title
    FROM journal_records jr
    JOIN students s ON jr.student_id = s.id
    JOIN study_groups g ON s.group_id = g.id
    JOIN subjects sub ON jr.subject_id = sub.id
    WHERE jr.id = ?
  `).get(req.params.id);

  if (!record) return res.status(404).json({ message: 'Запись не найдена' });
  res.json(record);
});

const journalValidation = [
  body('student_id').isInt({ min: 1 }).withMessage('Выберите студента'),
  body('subject_id').isInt({ min: 1 }).withMessage('Выберите дисциплину'),
  body('lesson_date').isISO8601().withMessage('Укажите корректную дату (ГГГГ-ММ-ДД)'),
  body('attendance').isIn(['present', 'absent', 'late']).withMessage('Статус должен быть: present, absent или late'),
  body('grade')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 0, max: 100 })
    .withMessage('Оценка должна быть числом от 0 до 100'),
  body('comment').optional().isString().isLength({ max: 255 }).withMessage('Комментарий не длиннее 255 символов')
];

app.post('/api/journal', authMiddleware, adminMiddleware, journalValidation, handleValidation, (req, res) => {
  const { student_id, subject_id, lesson_date, attendance, comment = '' } = req.body;
  const grade = req.body.grade === '' || req.body.grade === undefined || req.body.grade === null ? null : Number(req.body.grade);

  const studentExists = db.prepare('SELECT id FROM students WHERE id = ?').get(student_id);
  const subjectExists = db.prepare('SELECT id FROM subjects WHERE id = ?').get(subject_id);
  if (!studentExists || !subjectExists) {
    return res.status(400).json({ message: 'Указанный студент или предмет не существует' });
  }

  const info = db
    .prepare('INSERT INTO journal_records (student_id, subject_id, lesson_date, attendance, grade, comment) VALUES (?, ?, ?, ?, ?, ?)')
    .run(student_id, subject_id, lesson_date, attendance, grade, comment);

  const created = db.prepare('SELECT * FROM journal_records WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(created);
});

app.put('/api/journal/:id', authMiddleware, adminMiddleware, journalValidation, handleValidation, (req, res) => {
  const existing = db.prepare('SELECT id FROM journal_records WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ message: 'Запись не найдена' });

  const { student_id, subject_id, lesson_date, attendance, comment = '' } = req.body;
  const grade = req.body.grade === '' || req.body.grade === undefined || req.body.grade === null ? null : Number(req.body.grade);

  db.prepare(`
    UPDATE journal_records
    SET student_id = ?, subject_id = ?, lesson_date = ?, attendance = ?, grade = ?, comment = ?
    WHERE id = ?
  `).run(student_id, subject_id, lesson_date, attendance, grade, comment, req.params.id);

  const updated = db.prepare('SELECT * FROM journal_records WHERE id = ?').get(req.params.id);
  res.status(200).json(updated);
});

app.delete('/api/journal/:id', authMiddleware, adminMiddleware, (req, res) => {
  const existing = db.prepare('SELECT id FROM journal_records WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ message: 'Запись не найдена' });

  db.prepare('DELETE FROM journal_records WHERE id = ?').run(req.params.id);
  res.status(200).json({ message: 'Запись успешно удалена' });
});

app.listen(PORT, () => {
  console.log(`Сервер запущен: http://localhost:${PORT}`);
  console.log(`Swagger API:     http://localhost:${PORT}/api-docs`);
});