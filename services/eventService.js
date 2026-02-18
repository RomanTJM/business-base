const db = require('../db');

/**
 * Записывает событие в audit log.
 */
async function logEvent({ requestId, action, oldStatus, newStatus, userId, userName, details }) {
  await db('events').insert({
    request_id: requestId,
    action,
    old_status: oldStatus || null,
    new_status: newStatus || null,
    user_id: userId || null,
    user_name: userName || null,
    details: details || null,
    created_at: new Date().toISOString().split('T')[0]
  });
}

/**
 * Возвращает историю событий по заявке.
 */
async function getEventsByRequestId(requestId) {
  return db('events')
    .where({ request_id: requestId })
    .orderBy('id', 'asc');
}

module.exports = { logEvent, getEventsByRequestId };
