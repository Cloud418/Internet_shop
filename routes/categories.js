const router = require('express').Router();
const db = require('../db');
const { auth, admin } = require('../middleware/auth');

function validate(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  return name.length >= 2 && name.length <= 50 ? { name } : null;
}

router.get('/', (req, res) => {
  res.json(db.prepare('SELECT * FROM categories ORDER BY name').all());
});

router.get('/:id', (req, res) => {
  const c = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Категория не найдена' });
  res.json(c);
});

router.post('/', auth, admin, (req, res) => {
  const data = validate(req.body);
  if (!data) return res.status(400).json({ error: 'Название: от 2 до 50 символов' });
  try {
    const info = db.prepare('INSERT INTO categories (name) VALUES (?)').run(data.name);
    res.status(201).json({ id: info.lastInsertRowid, ...data });
  } catch {
    res.status(400).json({ error: 'Категория с таким названием уже существует' });
  }
});

router.put('/:id', auth, admin, (req, res) => {
  const data = validate(req.body);
  if (!data) return res.status(400).json({ error: 'Название: от 2 до 50 символов' });
  try {
    const info = db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(data.name, req.params.id);
    if (!info.changes) return res.status(404).json({ error: 'Категория не найдена' });
    res.json({ id: +req.params.id, ...data });
  } catch {
    res.status(400).json({ error: 'Категория с таким названием уже существует' });
  }
});

router.delete('/:id', auth, admin, (req, res) => {
  try {
    const info = db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
    if (!info.changes) return res.status(404).json({ error: 'Категория не найдена' });
    res.json({ message: 'Категория удалена' });
  } catch {
    res.status(400).json({ error: 'Нельзя удалить категорию, в которой есть товары' });
  }
});

module.exports = router;
