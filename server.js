const express = require('express');
const session = require('express-session');
const path = require('path');
const db = require('./db');
const authRoutes = require('./routes/auth');
const requestRoutes = require('./routes/requests');
const { errorHandler } = require('./middleware/errorHandler');

const app = express();

// --- Middleware ---
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(session({
  secret: process.env.SESSION_SECRET || 'repair-service-secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, 'public')));

// --- Routes ---
app.use('/api/auth', authRoutes);
app.use('/api/requests', requestRoutes);

// Healthcheck для Docker
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// 404 для несуществующих API-маршрутов
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Маршрут не найден' });
});

// --- Глобальный обработчик ошибок ---
app.use(errorHandler);

const PORT = process.env.PORT || 3000;

async function start() {
  await db.migrate.latest();
  await db.seed.run();
  app.listen(PORT, () => {
    console.log(`Сервер запущен: http://localhost:${PORT}`);
  });
}

if (require.main === module) {
  start().catch(console.error);
}

module.exports = app;
