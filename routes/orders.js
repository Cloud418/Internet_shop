const router = require('express').Router();
const db = require('../db');
const { auth, admin } = require('../middleware/auth');

router.use(auth);

const STATUSES = ['new', 'paid', 'shipped', 'delivered', 'cancelled'];

function withItems(order) {
  order.items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  return order;
}

// Оформление заказа из корзины — одной транзакцией
const checkout = db.transaction((userId, address) => {
  const cart = db.prepare(`
    SELECT ci.product_id, ci.quantity, p.name, p.price, p.stock
    FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.user_id = ?`).all(userId);
  if (!cart.length) throw { status: 400, message: 'Корзина пуста' };
  for (const i of cart)
    if (i.quantity > i.stock) throw { status: 400, message: `Недостаточно товара «${i.name}» на складе (доступно: ${i.stock})` };
  const total = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  const orderId = db.prepare('INSERT INTO orders (user_id,total,address) VALUES (?,?,?)')
    .run(userId, total, address).lastInsertRowid;
  const addItem = db.prepare('INSERT INTO order_items (order_id,product_id,name,price,quantity) VALUES (?,?,?,?,?)');
  const dec = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
  for (const i of cart) { addItem.run(orderId, i.product_id, i.name, i.price, i.quantity); dec.run(i.quantity, i.product_id); }
  db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);
  return orderId;
});

// Вернуть товары на склад при отмене/удалении
function restock(orderId) {
  db.prepare(`UPDATE products SET stock = stock + (SELECT quantity FROM order_items
              WHERE order_id = ? AND product_id = products.id)
              WHERE id IN (SELECT product_id FROM order_items WHERE order_id = ? AND product_id IS NOT NULL)`)
    .run(orderId, orderId);
}

router.post('/', (req, res) => {
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
  if (address.length < 5) return res.status(400).json({ error: 'Адрес доставки: минимум 5 символов' });
  try {
    const id = checkout(req.user.id, address);
    res.status(201).json(withItems(db.prepare('SELECT * FROM orders WHERE id = ?').get(id)));
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    throw e;
  }
});

// Пользователь видит свои заказы, администратор — все
router.get('/', (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const rows = db.prepare(`SELECT o.*, u.email AS user_email FROM orders o JOIN users u ON u.id = o.user_id
    ${isAdmin ? '' : 'WHERE o.user_id = ?'} ORDER BY o.id DESC`).all(...(isAdmin ? [] : [req.user.id]));
  res.json(rows.map(withItems));
});

router.get('/:id', (req, res) => {
  const o = db.prepare('SELECT o.*, u.email AS user_email FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id = ?').get(req.params.id);
  if (!o || (req.user.role !== 'admin' && o.user_id !== req.user.id))
    return res.status(404).json({ error: 'Заказ не найден' });
  res.json(withItems(o));
});

// Смена статуса: админ — любой; пользователь — только отмена своего нового заказа
router.put('/:id/status', (req, res) => {
  const status = req.body?.status;
  if (!STATUSES.includes(status)) return res.status(400).json({ error: `Статус: ${STATUSES.join(', ')}` });
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  const isAdmin = req.user.role === 'admin';
  if (!o || (!isAdmin && o.user_id !== req.user.id)) return res.status(404).json({ error: 'Заказ не найден' });
  if (!isAdmin && !(status === 'cancelled' && o.status === 'new'))
    return res.status(403).json({ error: 'Вы можете только отменить новый заказ' });
  db.transaction(() => {
    if (status === 'cancelled' && o.status !== 'cancelled') restock(o.id);
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, o.id);
  })();
  res.json(withItems(db.prepare('SELECT * FROM orders WHERE id = ?').get(o.id)));
});

router.delete('/:id', admin, (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!o) return res.status(404).json({ error: 'Заказ не найден' });
  db.transaction(() => {
    if (o.status !== 'cancelled') restock(o.id);
    db.prepare('DELETE FROM orders WHERE id = ?').run(o.id);
  })();
  res.json({ message: 'Заказ удалён' });
});

module.exports = router;
