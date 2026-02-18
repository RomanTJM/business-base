const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const requestService = require('../services/requestService');
const { getEventsByRequestId } = require('../services/eventService');

// Список заявок
router.get('/', requireAuth(), asyncHandler(async (req, res) => {
  const requests = await requestService.getRequests({
    status: req.query.status,
    userRole: req.session.userRole,
    userId: req.session.userId
  });
  res.json(requests);
}));

// Создание заявки (диспетчер)
router.post('/', requireAuth('dispatcher'), asyncHandler(async (req, res) => {
  const clientName = (req.body.clientName || '').trim();
  const phone = (req.body.phone || '').trim();
  const address = (req.body.address || '').trim();
  const problemText = (req.body.problemText || '').trim();

  if (!clientName || !phone || !address || !problemText) {
    return res.status(400).json({ error: 'Все поля обязательны: имя клиента, телефон, адрес, описание проблемы' });
  }

  const request = await requestService.createRequest({
    clientName, phone, address, problemText,
    userId: req.session.userId,
    userName: req.session.userName
  });
  res.status(201).json(request);
}));

// Назначить мастера (диспетчер)
router.patch('/:id/assign', requireAuth('dispatcher'), asyncHandler(async (req, res) => {
  const { masterId } = req.body;

  if (!masterId) {
    return res.status(400).json({ error: 'Выберите мастера для назначения' });
  }

  const result = await requestService.assignMaster({
    requestId: Number(req.params.id),
    masterId: Number(masterId),
    userId: req.session.userId,
    userName: req.session.userName
  });

  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result.data);
}));

// Отменить заявку (диспетчер)
router.patch('/:id/cancel', requireAuth('dispatcher'), asyncHandler(async (req, res) => {
  const result = await requestService.cancelRequest({
    requestId: Number(req.params.id),
    userId: req.session.userId,
    userName: req.session.userName
  });

  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result.data);
}));

// Взять в работу (мастер) — ЗАЩИТА ОТ ГОНКИ
router.patch('/:id/take', requireAuth('master'), asyncHandler(async (req, res) => {
  const result = await requestService.takeRequest({
    requestId: Number(req.params.id),
    userId: req.session.userId,
    userName: req.session.userName
  });

  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result.data);
}));

// Завершить заявку (мастер)
router.patch('/:id/complete', requireAuth('master'), asyncHandler(async (req, res) => {
  const result = await requestService.completeRequest({
    requestId: Number(req.params.id),
    userId: req.session.userId,
    userName: req.session.userName
  });

  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result.data);
}));

// История событий по заявке (audit log)
router.get('/:id/events', requireAuth(), asyncHandler(async (req, res) => {
  const events = await getEventsByRequestId(Number(req.params.id));
  res.json(events);
}));

module.exports = router;
