const express = require('express');
const router = express.Router();
const db = require('../db');
const { asyncHandler } = require('../middleware/errorHandler');

router.post('/login', asyncHandler(async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Укажите имя пользователя и пароль' });
  }

  const user = await db('users')
    .where({ username: username.trim(), password })
    .first();

  if (!user) {
    return res.status(401).json({ error: 'Неверные учётные данные' });
  }

  req.session.userId = user.id;
  req.session.userRole = user.role;
  req.session.userName = user.name;

  res.json({ id: user.id, name: user.name, role: user.role });
}));

router.post('/logout', (req, res) => {
  req.session.destroy();
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: 'Не авторизован' });
  }
  res.json({
    id: req.session.userId,
    name: req.session.userName,
    role: req.session.userRole
  });
});

router.get('/masters', asyncHandler(async (req, res) => {
  const masters = await db('users').where({ role: 'master' }).select('id', 'name');
  res.json(masters);
}));

module.exports = router;
