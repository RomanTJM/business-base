/**
 * Обёртка для async-обработчиков роутов.
 * Ловит ошибки и передаёт в Express error middleware.
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Глобальный обработчик ошибок.
 * Возвращает JSON с понятным сообщением.
 */
function errorHandler(err, req, res, _next) {
  console.error('[ERROR]', err.message || err);

  const status = err.status || 500;
  const message = status === 500
    ? 'Внутренняя ошибка сервера'
    : err.message;

  res.status(status).json({ error: message });
}

module.exports = { asyncHandler, errorHandler };
