const router = require('express').Router();
const db = require('../db');
const { auth, admin } = require('../middleware/auth');

function validate(b) {
  const errors = [];
  const data = {};
  data.name = typeof b?.name === 'string' ? b.name.trim() : '';
  if (data.name.length < 2 || data.name.length > 100) errors.push('Название: от 2 до 100 символов');
  data.description = typeof b?.description === 'string' ? b.description.trim() : '';
  data.price = Number(b?.price);
  if (!Number.isFinite(data.price) || data.price < 0) errors.push('Цена должна быть числом >= 0');
  data.stock = Number(b?.stock ?? 0);
  if (!Number.isInteger(data.stock) || data.stock < 0) errors.push('Остаток должен быть целым числом >= 0');
  data.category_id = Number(b?.category_id);
  if (!Number.isInteger(data.category_id) ||
      !db.prepare('SELECT 1 FROM categories WHERE id = ?').get(data.category_id))
    errors.push('Укажите существующую категорию');
  data.image_url = typeof b?.image_url === 'string' ? b.image_url.trim() : '';
  data.seller_name = typeof b?.seller_name === 'string' ? b.seller_name.trim() : '';
  if (data.seller_name.length > 60) errors.push('Продавец: до 60 символов');
  return { data, errors };
}

const SELECT = `SELECT p.*, c.name AS category_name,
  (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.product_id = p.id) AS rating,
  (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) AS reviews_count
  FROM products p JOIN categories c ON c.id = p.category_id`;

// Список с поиском, фильтром по категории и пагинацией
router.get('/', (req, res) => {
  const where = [], params = [];
  if (req.query.category) { where.push('p.category_id = ?'); params.push(Number(req.query.category)); }
  if (req.query.q) { where.push('(p.name LIKE ? OR p.description LIKE ?)'); params.push(`%${req.query.q}%`, `%${req.query.q}%`); }
  const sql = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 12));
  const total = db.prepare(`SELECT COUNT(*) c FROM products p${sql}`).get(...params).c;
  const sort = { price_asc: 'p.price ASC', price_desc: 'p.price DESC', name: 'p.name ASC' }[req.query.sort] || 'p.id DESC';
  const items = db.prepare(`${SELECT}${sql} ORDER BY ${sort} LIMIT ? OFFSET ?`)
    .all(...params, limit, (page - 1) * limit);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

router.get('/:id', (req, res) => {
  const p = db.prepare(`${SELECT} WHERE p.id = ?`).get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Товар не найден' });
  res.json(p);
});

// Отзывы товара: рейтинг и список
router.get('/:id/reviews', (req, res) => {
  if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(req.params.id))
    return res.status(404).json({ error: 'Товар не найден' });
  const items = db.prepare(
    'SELECT id, user_id, author, rating, text, created_at FROM reviews WHERE product_id = ? ORDER BY id DESC'
  ).all(req.params.id);
  const avg = db.prepare('SELECT ROUND(AVG(rating), 1) AS rating, COUNT(*) AS count FROM reviews WHERE product_id = ?')
    .get(req.params.id);
  res.json({ items, rating: avg.rating, count: avg.count });
});

// Свой отзыв: оценка 1–5 и текст. Повторная отправка заменяет прошлый отзыв
router.post('/:id/reviews', auth, (req, res) => {
  if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(req.params.id))
    return res.status(404).json({ error: 'Товар не найден' });
  const rating = Number(req.body?.rating);
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!Number.isInteger(rating) || rating < 1 || rating > 5)
    return res.status(400).json({ error: 'Оценка: целое число от 1 до 5' });
  if (text.length > 1000) return res.status(400).json({ error: 'Отзыв: до 1000 символов' });
  const user = db.prepare('SELECT name FROM users WHERE id = ?').get(req.user.id);
  db.prepare(`INSERT INTO reviews (product_id,user_id,author,rating,text) VALUES (?,?,?,?,?)
              ON CONFLICT(product_id,user_id) DO UPDATE SET
                rating = excluded.rating, text = excluded.text, created_at = CURRENT_TIMESTAMP`)
    .run(req.params.id, req.user.id, user?.name || 'Покупатель', rating, text);
  res.status(201).json(db.prepare(
    'SELECT id, user_id, author, rating, text, created_at FROM reviews WHERE product_id = ? AND user_id = ?'
  ).get(req.params.id, req.user.id));
});

router.post('/', auth, admin, (req, res) => {
  const { data, errors } = validate(req.body);
  if (errors.length) return res.status(400).json({ error: errors.join('; '), errors });
  const info = db.prepare(
    'INSERT INTO products (category_id,name,description,price,stock,image_url,seller_name) VALUES (@category_id,@name,@description,@price,@stock,@image_url,@seller_name)'
  ).run(data);
  res.status(201).json(db.prepare(`${SELECT} WHERE p.id = ?`).get(info.lastInsertRowid));
});

router.put('/:id', auth, admin, (req, res) => {
  if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(req.params.id))
    return res.status(404).json({ error: 'Товар не найден' });
  const { data, errors } = validate(req.body);
  if (errors.length) return res.status(400).json({ error: errors.join('; '), errors });
  db.prepare(
    'UPDATE products SET category_id=@category_id,name=@name,description=@description,price=@price,stock=@stock,image_url=@image_url,seller_name=@seller_name WHERE id=@id'
  ).run({ ...data, id: req.params.id });
  res.json(db.prepare(`${SELECT} WHERE p.id = ?`).get(req.params.id));
});

router.delete('/:id', auth, admin, (req, res) => {
  const info = db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Товар не найден' });
  res.json({ message: 'Товар удалён' });
});

module.exports = router;
