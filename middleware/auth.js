const jwt = require('jsonwebtoken');
const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

function sign(user) {
  return jwt.sign({ id: user.id, role: user.role }, SECRET, { expiresIn: '7d' });
}

// Требует валидный JWT: 401, если токена нет или он неверный
function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Требуется авторизация' });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Неверный или просроченный токен' });
  }
}

// Только для администратора: 403 для обычных пользователей
function admin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Доступ только для администратора' });
  next();
}

module.exports = { sign, auth, admin };
