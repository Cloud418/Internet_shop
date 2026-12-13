// Простой интеграционный тест API: node test.js
process.env.DB_FILE = ':memory:';
const assert = require('assert');
const app = require('./server');

(async () => {
  const server = app.listen(0);
  const base = `http://localhost:${server.address().port}/api`;
  const call = async (method, url, body, token) => {
    const r = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, data: await r.json().catch(() => null) };
  };
  const ok = (name, cond) => { assert(cond, name); console.log('OK  ', name); };

  // Регистрация и вход
  let r = await call('POST', '/auth/register', { name: 'A', email: 'bad', password: '1' });
  ok('регистрация с плохими данными -> 400', r.status === 400);
  r = await call('POST', '/auth/register', { name: 'Иван', email: 'ivan@test.com', password: 'secret1' });
  ok('регистрация -> 201', r.status === 201 && r.data.token);
  const user = r.data.token;
  r = await call('POST', '/auth/register', { name: 'Иван', email: 'ivan@test.com', password: 'secret1' });
  ok('повторный email -> 400', r.status === 400);
  r = await call('POST', '/auth/login', { email: 'ivan@test.com', password: 'wrong' });
  ok('неверный пароль -> 401', r.status === 401);
  r = await call('POST', '/auth/login', { email: 'admin@shop.local', password: 'admin123' });
  ok('вход админа -> 200', r.status === 200 && r.data.user.role === 'admin');
  const admin = r.data.token;

  // Каталог
  r = await call('GET', '/products');
  ok('каталог публичный -> 200', r.status === 200 && r.data.items.length > 0);
  r = await call('GET', '/products/9999');
  ok('несуществующий товар -> 404', r.status === 404);
  r = await call('POST', '/products', { name: 'X', price: 1, category_id: 1 });
  ok('создание товара без токена -> 401', r.status === 401);
  r = await call('POST', '/products', { name: 'Тест', price: 100, stock: 5, category_id: 1 }, user);
  ok('создание товара обычным пользователем -> 403', r.status === 403);
  r = await call('POST', '/products', { name: 'T', price: -5, category_id: 999 }, admin);
  ok('невалидный товар -> 400', r.status === 400);
  r = await call('POST', '/products', { name: 'Тестовый товар', price: 100, stock: 5, category_id: 1 }, admin);
  ok('создание товара админом -> 201', r.status === 201);
  const pid = r.data.id;
  r = await call('PUT', `/products/${pid}`, { name: 'Тестовый товар 2', price: 150, stock: 5, category_id: 1 }, admin);
  ok('обновление товара -> 200', r.status === 200 && r.data.price === 150);

  // Корзина и заказ
  r = await call('GET', '/cart');
  ok('корзина без токена -> 401', r.status === 401);
  r = await call('POST', '/cart', { product_id: pid, quantity: 99 }, user);
  ok('больше остатка -> 400', r.status === 400);
  r = await call('POST', '/cart', { product_id: pid, quantity: 2 }, user);
  ok('добавление в корзину -> 201', r.status === 201 && r.data.total === 300);
  r = await call('PUT', `/cart/${pid}`, { quantity: 3 }, user);
  ok('изменение количества -> 200', r.data.total === 450);
  r = await call('POST', '/orders', { address: 'ул' }, user);
  ok('короткий адрес -> 400', r.status === 400);
  r = await call('POST', '/orders', { address: 'г. Москва, ул. Ленина, 1' }, user);
  ok('оформление заказа -> 201', r.status === 201 && r.data.total === 450 && r.data.items.length === 1);
  const oid = r.data.id;
  r = await call('GET', `/products/${pid}`);
  ok('остаток уменьшился', r.data.stock === 2);
  r = await call('GET', '/cart', null, user);
  ok('корзина очищена', r.data.items.length === 0);
  r = await call('POST', '/orders', { address: 'г. Москва, ул. Ленина, 1' }, user);
  ok('заказ из пустой корзины -> 400', r.status === 400);
  r = await call('PUT', `/orders/${oid}/status`, { status: 'shipped' }, user);
  ok('пользователь не меняет статус на shipped -> 403', r.status === 403);
  r = await call('PUT', `/orders/${oid}/status`, { status: 'paid' }, admin);
  ok('админ меняет статус -> 200', r.status === 200 && r.data.status === 'paid');
  r = await call('GET', '/orders', null, user);
  ok('пользователь видит свой заказ', r.data.length === 1);
  r = await call('GET', '/orders', null, admin);
  ok('админ видит все заказы', r.data.length >= 1);
  r = await call('DELETE', `/orders/${oid}`, null, admin);
  ok('удаление заказа админом -> 200', r.status === 200);
  r = await call('GET', `/products/${pid}`);
  ok('остаток возвращён при удалении заказа', r.data.stock === 5);
  r = await call('DELETE', `/products/${pid}`, null, admin);
  ok('удаление товара -> 200', r.status === 200);
  r = await call('DELETE', '/categories/1', null, admin);
  ok('удаление непустой категории -> 400', r.status === 400);

  console.log('\nВсе тесты пройдены');
  server.close();
})().catch(e => { console.error('FAIL:', e.message); process.exit(1); });
