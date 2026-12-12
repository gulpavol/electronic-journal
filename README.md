# Электронный журнал группы (Вариант 8)

Веб-приложение для учёта посещаемости и успеваемости студентов с разграничением прав доступа (`admin` и `student`).

## Стек технологий
- **Backend:** Node.js, Express, `express-validator`, `bcryptjs`, `jsonwebtoken` (JWT)
- **База данных:** SQLite (`better-sqlite3`), 5 связанных таблиц с внешними ключами
- **Frontend:** HTML5, CSS3, Bootstrap 5, Vanilla JS (Fetch API)
- **Документация API:** Swagger UI (`swagger-ui-express`)

## Запуск проекта
1. Установите зависимости: `npm install`
2. Запустите сервер: `node server.js`
3. Откройте в браузере:
   - Сайт: `http://localhost:3000`
   - Swagger API: `http://localhost:3000/api-docs`

## Тестовые аккаунты
- **Администратор:** `admin@univ.kz` / `admin123`
- **Студент:** `student@univ.kz` / `student123`

## Основные эндпоинты REST API
- `POST /api/auth/register` — регистрация (`201`, `400`)
- `POST /api/auth/login` — вход и получение JWT (`200`, `401`)
- `GET /api/journal` — список записей с фильтрами (`200`, `401`)
- `GET /api/journal/:id` — карточка записи (`200`, `404`)
- `POST /api/journal` — добавление записи, только `admin` (`201`, `400`, `401`)
- `PUT /api/journal/:id` — редактирование записи, только `admin` (`200`, `400`, `404`)
- `DELETE /api/journal/:id` — удаление записи, только `admin` (`200`, `404`)
- `GET /api/students/:id` — карточка студента со статистикой (`200`, `404`)
## Скриншоты 
<img width="1860" height="1038" alt="3" src="https://github.com/user-attachments/assets/77ba6c40-32d2-4c69-bef3-59ef1e8392b2" />
<img width="1846" height="1047" alt="2" src="https://github.com/user-attachments/assets/7fd06046-80fd-4c75-acc0-734435dc6af8" />
<img width="1842" height="1001" alt="1" src="https://github.com/user-attachments/assets/fdef5765-c760-417d-8596-990ffc0f5d4c" />
<img width="1841" height="1032" alt="5" src="https://github.com/user-attachments/assets/d5da1702-6c6b-4cc0-b29d-94b5b8024a71" />
<img width="1860" height="1031" alt="4" src="https://github.com/user-attachments/assets/2044a8ba-6fdc-4415-8ebd-6e2f51be9665" />
