const db = require('../db');
const { logEvent } = require('./eventService');

/**
 * Получение списка заявок.
 */
async function getRequests({ status, userRole, userId }) {
  let query = db('requests')
    .leftJoin('users', 'requests.assigned_to', 'users.id')
    .select('requests.*', 'users.name as master_name');

  if (status) {
    query = query.where('requests.status', status);
  }

  if (userRole === 'master') {
    query = query.where('requests.assigned_to', userId);
  }

  return query.orderBy('requests.created_at', 'desc');
}

/**
 * Получение одной заявки с именем мастера.
 */
async function getRequestById(id) {
  return db('requests')
    .leftJoin('users', 'requests.assigned_to', 'users.id')
    .select('requests.*', 'users.name as master_name')
    .where('requests.id', id)
    .first();
}

/**
 * Создание заявки.
 */
async function createRequest({ clientName, phone, address, problemText, userId, userName }) {
  const now = new Date().toISOString().split('T')[0];

  const [id] = await db('requests').insert({
    client_name: clientName,
    phone,
    address,
    problem_text: problemText,
    status: 'new',
    created_at: now,
    updated_at: now
  });

  await logEvent({
    requestId: id,
    action: 'created',
    newStatus: 'new',
    userId,
    userName,
    details: 'Заявка создана'
  });

  return getRequestById(id);
}

/**
 * Назначить мастера (new → assigned).
 */
async function assignMaster({ requestId, masterId, userId, userName }) {
  const master = await db('users').where({ id: masterId, role: 'master' }).first();
  if (!master) {
    return { error: 'Мастер не найден', status: 404 };
  }

  const updated = await db('requests')
    .where({ id: requestId, status: 'new' })
    .update({
      assigned_to: masterId,
      status: 'assigned',
      updated_at: new Date().toISOString().split('T')[0]
    });

  if (updated === 0) {
    return { error: 'Невозможно назначить мастера. Заявка не в статусе «Новая»', status: 409 };
  }

  await logEvent({
    requestId,
    action: 'assigned',
    oldStatus: 'new',
    newStatus: 'assigned',
    userId,
    userName,
    details: 'Назначен мастер: ' + master.name
  });

  return { data: await getRequestById(requestId) };
}

/**
 * Отменить заявку (new|assigned → canceled).
 */
async function cancelRequest({ requestId, userId, userName }) {
  const before = await db('requests').where({ id: requestId }).first();
  if (!before) {
    return { error: 'Заявка не найдена', status: 404 };
  }

  const updated = await db('requests')
    .where({ id: requestId })
    .whereIn('status', ['new', 'assigned'])
    .update({
      status: 'canceled',
      updated_at: new Date().toISOString().split('T')[0]
    });

  if (updated === 0) {
    return { error: 'Невозможно отменить заявку в статусе «' + statusLabel(before.status) + '»', status: 409 };
  }

  await logEvent({
    requestId,
    action: 'canceled',
    oldStatus: before.status,
    newStatus: 'canceled',
    userId,
    userName,
    details: 'Заявка отменена'
  });

  return { data: await getRequestById(requestId) };
}

/**
 * Взять в работу (assigned → in_progress). Защита от гонки.
 */
async function takeRequest({ requestId, userId, userName }) {
  // Атомарный UPDATE: обновляет только если статус = 'assigned' и заявка назначена на этого мастера
  const updated = await db('requests')
    .where({ id: requestId, status: 'assigned', assigned_to: userId })
    .update({
      status: 'in_progress',
      updated_at: new Date().toISOString().split('T')[0]
    });

  if (updated === 0) {
    const request = await db('requests').where({ id: requestId }).first();
    if (!request) {
      return { error: 'Заявка не найдена', status: 404 };
    }
    if (request.assigned_to !== userId) {
      return { error: 'Заявка назначена другому мастеру', status: 403 };
    }
    if (request.status === 'in_progress') {
      return { error: 'Заявка уже взята в работу', status: 409 };
    }
    return { error: 'Заявка недоступна для взятия в работу (статус: «' + statusLabel(request.status) + '»)', status: 409 };
  }

  await logEvent({
    requestId,
    action: 'taken',
    oldStatus: 'assigned',
    newStatus: 'in_progress',
    userId,
    userName,
    details: 'Мастер взял заявку в работу'
  });

  return { data: await getRequestById(requestId) };
}

/**
 * Завершить заявку (in_progress → done).
 */
async function completeRequest({ requestId, userId, userName }) {
  const updated = await db('requests')
    .where({ id: requestId, status: 'in_progress', assigned_to: userId })
    .update({
      status: 'done',
      updated_at: new Date().toISOString().split('T')[0]
    });

  if (updated === 0) {
    return { error: 'Невозможно завершить заявку. Убедитесь, что она в статусе «В работе» и назначена на вас', status: 409 };
  }

  await logEvent({
    requestId,
    action: 'completed',
    oldStatus: 'in_progress',
    newStatus: 'done',
    userId,
    userName,
    details: 'Заявка завершена'
  });

  return { data: await getRequestById(requestId) };
}

function statusLabel(status) {
  const labels = { new: 'Новая', assigned: 'Назначена', in_progress: 'В работе', done: 'Выполнена', canceled: 'Отменена' };
  return labels[status] || status;
}

module.exports = { getRequests, getRequestById, createRequest, assignMaster, cancelRequest, takeRequest, completeRequest };
