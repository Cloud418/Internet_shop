const express = require('express');
const path = require('path');
const swaggerUi = require('swagger-ui-express');
require('./db');

const app = express();
app.use(express.json());

app.use('/api/auth', require('./routes/auth'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/products', require('./routes/products'));
app.use('/api/cart', require('./routes/cart'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(require('./docs/openapi.json')));

app.use(express.static(path.join(__dirname, 'public')));

// 404 для несуществующих API-маршрутов
app.use('/api', (req, res) => res.status(404).json({ error: 'Маршрут не найден' }));

// Некорректный JSON и прочие ошибки
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Некорректный JSON' });
  console.error(err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, () => console.log(`http://localhost:${PORT}  (Swagger: /api-docs)`));
module.exports = app;
