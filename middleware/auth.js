function requireAuth(role) {
  return (req, res, next) => {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ error: 'Не авторизован' });
    }
    if (role && req.session.userRole !== role) {
      return res.status(403).json({ error: 'Нет доступа' });
    }
    next();
  };
}

module.exports = { requireAuth };
