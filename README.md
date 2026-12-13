# 🛒 Интернет-магазин: каталог, корзина, заказы

Учебный full-stack проект: REST API на Node.js + Express, база данных SQLite, фронтенд на чистом HTML/CSS/JS (без сборки).

## Возможности

- **Каталог**: поиск, фильтр по категории, сортировка, пагинация, карточка товара
- **Корзина**: добавление, изменение количества, удаление, проверка остатков
- **Заказы**: оформление из корзины (одной транзакцией), история, отмена, смена статуса администратором
- **Авторизация**: регистрация и вход по JWT, пароли хранятся в виде хэша (bcrypt)
- **Роли**: `user` и `admin` (админ управляет товарами, категориями и всеми заказами)
- **Валидация** на сервере и на клиенте, корректные коды ответов (200, 201, 400, 401, 403, 404)
- **Swagger UI** с описанием API: `/api-docs`

## Стек

| Слой | Технологии |
|---|---|
| Backend | Node.js 18+, Express 4, JWT (`jsonwebtoken`), `bcryptjs` |
| База данных | SQLite (`better-sqlite3`), 6 связанных таблиц |
| Frontend | HTML5, CSS3 (адаптивная вёрстка), Vanilla JS |
| Документация | OpenAPI 3 + Swagger UI |

## Запуск

```bash
git clone <url-репозитория>
cd shop
npm install
npm start
```

Открыть в браузере: <http://localhost:3000> · Swagger: <http://localhost:3000/api-docs>

База `shop.db` создаётся автоматически при первом запуске и заполняется тестовыми данными.

**Администратор по умолчанию:** `admin@shop.local` / `admin123`

Переменные окружения (необязательно): `PORT` (по умолчанию 3000), `JWT_SECRET` (**обязательно смените в продакшене**), `DB_FILE`.

Тесты API: `npm test`

## Структура проекта

```
server.js            точка входа, подключение маршрутов
db.js                схема БД и начальные данные
middleware/auth.js   JWT: проверка токена и роли admin
routes/              auth, categories, products, cart, orders
public/              фронтенд (страницы, css, js)
docs/                openapi.json, ER-диаграмма, скриншоты
test.js              интеграционные тесты API
```

## Страницы фронтенда

| Страница | Назначение |
|---|---|
| `/` | каталог (список) |
| `/product.html?id=` | карточка товара |
| `/login.html`, `/register.html` | вход и регистрация |
| `/cart.html` | корзина и оформление заказа |
| `/orders.html` | заказы пользователя (у админа — все) |
| `/profile.html` | профиль и купленные товары |
| `/admin.html` | админ-панель: товары и категории |
| `/product-form.html` | форма добавления/редактирования товара |

## API (кратко)

| Метод | URL | Доступ |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | все |
| GET | `/api/auth/me` | авторизованный |
| GET | `/api/products`, `/api/products/:id` | все |
| POST/PUT/DELETE | `/api/products[/:id]` | admin |
| GET | `/api/categories[/:id]` | все |
| POST/PUT/DELETE | `/api/categories[/:id]` | admin |
| GET/POST/DELETE | `/api/cart` | авторизованный |
| PUT/DELETE | `/api/cart/:productId` | авторизованный |
| GET/POST | `/api/orders` | авторизованный |
| GET | `/api/orders/:id` | владелец / admin |
| PUT | `/api/orders/:id/status` | admin (пользователь — только отмена нового) |
| DELETE | `/api/orders/:id` | admin |

Полное описание с примерами — в Swagger UI (`/api-docs`) и `docs/openapi.json` (его можно импортировать в Postman: *Import → File*).

## ER-диаграмма

![ER-диаграмма](docs/er-diagram.png)

## Скриншоты

| Каталог | Карточка товара |
|---|---|
| ![](docs/screenshots/01-catalog.png) | ![](docs/screenshots/03-product.png) |

| Корзина | Заказы |
|---|---|
| ![](docs/screenshots/04-cart.png) | ![](docs/screenshots/05-orders-user.png) |

| Админ: товары | Форма товара |
|---|---|
| ![](docs/screenshots/06-admin-products.png) | ![](docs/screenshots/07-product-form.png) |

| Валидация формы | Мобильная версия |
|---|---|
| ![](docs/screenshots/02-register-validation.png) | ![](docs/screenshots/09-mobile.png) |
