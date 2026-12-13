const router = require('express').Router();
const db = require('../db');
const { auth } = require('../middleware/auth');

router.use(auth);

function getCart(userId) {
  const items = db.prepare(`
    SELECT ci.id, ci.product_id, ci.quantity, p.name, p.price, p.stock, p.image_url,
           ci.quantity * p.price AS subtotal
    FROM cart_items ci JOIN products p ON p.id = ci.product_id
    WHERE ci.user_id = ? ORDER BY ci.id`).all(userId);
  return { items, total: items.reduce((s, i) => s + i.subtotal, 0) };
}

const parseQty = v => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);

router.get('/', (req, res) => res.json(getCart(req.user.id)));

// Добавить товар (если уже есть — увеличить количество)
router.post('/', (req, res) => {
  const productId = Number(req.body?.product_id);
  const qty = parseQty(req.body?.quantity ?? 1);
  if (!Number.isInteger(productId) || !qty)
    return res.status(400).json({ error: 'Укажите product_id и целое quantity > 0' });
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  if (!product) return res.status(404).json({ error: 'Товар не найден' });
  const existing = db.prepare('SELECT quantity FROM cart_items WHERE user_id=? AND product_id=?')
    .get(req.user.id, productId);
  const newQty = (existing?.quantity || 0) + qty;
  if (newQty > product.stock)
    return res.status(400).json({ error: `Недостаточно товара на складе (доступно: ${product.stock})` });
  db.prepare(`INSERT INTO cart_items (user_id,product_id,quantity) VALUES (?,?,?)
              ON CONFLICT(user_id,product_id) DO UPDATE SET quantity = excluded.quantity`)
    .run(req.user.id, productId, newQty);
  res.status(201).json(getCart(req.user.id));
});

// Изменить количество
router.put('/:productId', (req, res) => {
  const qty = parseQty(req.body?.quantity);
  if (!qty) return res.status(400).json({ error: 'quantity должно быть целым числом > 0' });
  const product = db.prepare('SELECT stock FROM products WHERE id = ?').get(req.params.productId);
  const item = db.prepare('SELECT id FROM cart_items WHERE user_id=? AND product_id=?')
    .get(req.user.id, req.params.productId);
  if (!item || !product) return res.status(404).json({ error: 'Товара нет в корзине' });
  if (qty > product.stock)
    return res.status(400).json({ error: `Недостаточно товара на складе (доступно: ${product.stock})` });
  db.prepare('UPDATE cart_items SET quantity=? WHERE id=?').run(qty, item.id);
  res.json(getCart(req.user.id));
});

router.delete('/:productId', (req, res) => {
  const info = db.prepare('DELETE FROM cart_items WHERE user_id=? AND product_id=?')
    .run(req.user.id, req.params.productId);
  if (!info.changes) return res.status(404).json({ error: 'Товара нет в корзине' });
  res.json(getCart(req.user.id));
});

router.delete('/', (req, res) => {
  db.prepare('DELETE FROM cart_items WHERE user_id=?').run(req.user.id);
  res.json({ items: [], total: 0 });
});

module.exports = router;
