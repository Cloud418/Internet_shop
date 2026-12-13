const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');

const db = new Database(process.env.DB_FILE || path.join(__dirname, 'shop.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS categories (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price       REAL NOT NULL CHECK (price >= 0),
  stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  image_url   TEXT NOT NULL DEFAULT '',
  seller_name TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS cart_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity   INTEGER NOT NULL CHECK (quantity > 0),
  UNIQUE (user_id, product_id)
);
CREATE TABLE IF NOT EXISTS orders (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status     TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','paid','shipped','delivered','cancelled')),
  total      REAL NOT NULL,
  address    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS order_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  name       TEXT NOT NULL,
  price      REAL NOT NULL,
  quantity   INTEGER NOT NULL CHECK (quantity > 0)
);
CREATE TABLE IF NOT EXISTS reviews (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author     TEXT NOT NULL,
  rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (product_id, user_id)
);
`);

// Доращивание старой базы: колонка продавца появилась позже
const hasColumn = (table, column) =>
  db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column);
if (!hasColumn('products', 'seller_name'))
  db.exec("ALTER TABLE products ADD COLUMN seller_name TEXT NOT NULL DEFAULT ''");

// Товары для начального заполнения: фото, продавец
const ITEMS = [
  { cat: 0, name: 'Смартфон Nova X', description: 'Экран 6.5", 128 ГБ, тройная камера. Алюминиевый корпус, влагозащита IP68.', price: 29990, stock: 15, seller: 'Nova Store', image: '/images/products/nova-x.jpg' },
  { cat: 0, name: 'Смартфон Pulse 5G', description: 'Поддержка 5G, батарея 5000 мАч, быстрая зарядка 65 Вт, стереодинамики.', price: 39990, stock: 8, seller: 'Pulse Mobile', image: '/images/products/pulse-5g.jpg' },
  { cat: 0, name: 'Смартфон Lite A1', description: 'Бюджетная модель на каждый день. 64 ГБ, экран 6.1", два слота SIM.', price: 14990, stock: 30, seller: 'Pulse Mobile', image: '/images/products/lite-a1.jpg' },
  { cat: 1, name: 'Ноутбук Aero 14', description: '14", 16 ГБ ОЗУ, SSD 512 ГБ, вес 1.2 кг. Работает до 12 часов от батареи.', price: 74990, stock: 6, seller: 'Aero Computers', image: '/images/products/aero-14.jpg' },
  { cat: 1, name: 'Ноутбук Studio 16', description: '16", дискретная графика, для работы и игр. Экран 165 Гц, подсветка клавиатуры.', price: 119990, stock: 3, seller: 'Aero Computers', image: '/images/products/studio-16.jpg' },
  { cat: 2, name: 'Беспроводные наушники', description: 'Шумоподавление, до 30 часов работы, кейс с зарядкой, Bluetooth 5.3.', price: 7990, stock: 40, seller: 'SoundLab', image: '/images/products/headphones.jpg' },
  { cat: 2, name: 'Зарядное устройство 65 Вт', description: 'Быстрая зарядка, USB-C, компактный корпус. Подходит для ноутбуков и смартфонов.', price: 2490, stock: 60, seller: 'SoundLab', image: '/images/products/charger.jpg' },
  { cat: 2, name: 'Чехол для смартфона', description: 'Мягкий силикон, несколько цветов, защита камеры и углов.', price: 590, stock: 100, seller: 'CasePoint', image: '/images/products/case.jpg' },
];

const REVIEWS = [
  ['Смартфон Nova X', 'Анна', 5, 'Пользуюсь месяц. Камера отличная, батарея держит целый день.'],
  ['Смартфон Nova X', 'Дмитрий', 4, 'Хороший телефон за свои деньги. Чехол в комплекте был бы кстати.'],
  ['Смартфон Nova X', 'Ольга', 5, 'Быстрый, экран яркий. Доставка пришла за два дня.'],
  ['Смартфон Pulse 5G', 'Сергей', 5, '5G работает в Москве стабильно, зарядка очень быстрая.'],
  ['Смартфон Pulse 5G', 'Марина', 4, 'Немного тяжелее, чем ожидала, но в остальном отлично.'],
  ['Смартфон Lite A1', 'Иван', 4, 'Для звонков и мессенджеров хватает. Цена радует.'],
  ['Смартфон Lite A1', 'Пётр', 3, 'Камера слабовата вечером, но за эту цену нормально.'],
  ['Ноутбук Aero 14', 'Алексей', 5, 'Лёгкий, тихий, батарея держит весь рабочий день.'],
  ['Ноутбук Aero 14', 'Ксения', 5, 'Брала для учёбы. Всё летает, экран хороший.'],
  ['Ноутбук Studio 16', 'Роман', 4, 'Мощный, игры тянет. Вентиляторы слышно под нагрузкой.'],
  ['Беспроводные наушники', 'Елена', 5, 'Шумоподавление работает, в метро почти тихо.'],
  ['Беспроводные наушники', 'Максим', 4, 'Звук хороший, но кейс немного крупный.'],
  ['Зарядное устройство 65 Вт', 'Артём', 5, 'Заряжает ноутбук и телефон сразу. Компактное.'],
  ['Чехол для смартфона', 'Вера', 4, 'Сел плотно, приятный на ощупь. Цвет чуть темнее фото.'],
];

// Начальные данные: администратор, категории, товары, отзывы
function seed() {
  if (db.prepare('SELECT COUNT(*) c FROM users').get().c === 0) {
    const hash = bcrypt.hashSync('admin123', 10);
    db.prepare("INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,'admin')")
      .run('Администратор', 'admin@shop.local', hash);
  }
  if (db.prepare('SELECT COUNT(*) c FROM categories').get().c === 0) {
    const addCat = db.prepare('INSERT INTO categories (name) VALUES (?)');
    const cats = ['Смартфоны', 'Ноутбуки', 'Аксессуары'].map(n => addCat.run(n).lastInsertRowid);
    const addProd = db.prepare(
      'INSERT INTO products (category_id,name,description,price,stock,image_url,seller_name) VALUES (?,?,?,?,?,?,?)');
    for (const it of ITEMS) addProd.run(cats[it.cat], it.name, it.description, it.price, it.stock, it.image, it.seller);
  }

  // Фото и продавец для товаров, созданных до появления этих полей
  const setImage = db.prepare("UPDATE products SET image_url = ? WHERE name = ? AND (image_url IS NULL OR image_url = '')");
  const setSeller = db.prepare("UPDATE products SET seller_name = ? WHERE name = ? AND (seller_name IS NULL OR seller_name = '')");
  for (const it of ITEMS) { setImage.run(it.image, it.name); setSeller.run(it.seller, it.name); }

  if (db.prepare('SELECT COUNT(*) c FROM reviews').get().c === 0) {
    const addReview = db.prepare('INSERT INTO reviews (product_id,user_id,author,rating,text) VALUES (?,NULL,?,?,?)');
    for (const [name, author, rating, text] of REVIEWS) {
      const p = db.prepare('SELECT id FROM products WHERE name = ?').get(name);
      if (p) addReview.run(p.id, author, rating, text);
    }
  }
}
seed();

module.exports = db;
