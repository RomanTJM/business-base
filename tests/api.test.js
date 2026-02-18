process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../server');
const db = require('../db');

beforeAll(async () => {
  await db.migrate.latest();
  // Очистка для чистого состояния
  await db('events').del();
  await db('requests').del();
  await db('users').del();
  await db.seed.run();
});

afterAll(async () => {
  await db.destroy();
});

describe('Авторизация', () => {
  test('вход с правильными данными', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'dispatcher', password: 'password' })
      .expect(200);

    expect(res.body.role).toBe('dispatcher');
    expect(res.body.name).toBe('Иванов Иван');
  });

  test('вход с неверным паролем — 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'dispatcher', password: 'wrong' })
      .expect(401);

    expect(res.body.error).toBeDefined();
  });

  test('вход без данных — 400', async () => {
    await request(app)
      .post('/api/auth/login')
      .send({})
      .expect(400);
  });

  test('доступ без авторизации — 401', async () => {
    await request(app)
      .get('/api/requests')
      .expect(401);
  });
});

describe('Валидация заявок', () => {
  let agent;

  beforeAll(async () => {
    agent = request.agent(app);
    await agent
      .post('/api/auth/login')
      .send({ username: 'dispatcher', password: 'password' });
  });

  test('создание без обязательных полей — 400', async () => {
    const res = await agent
      .post('/api/requests')
      .send({ clientName: 'Тест' })
      .expect(400);

    expect(res.body.error).toBeDefined();
  });

  test('создание с пустыми строками (пробелы) — 400', async () => {
    await agent
      .post('/api/requests')
      .send({
        clientName: '   ',
        phone: '+7 999 000 00 00',
        address: 'ул. Тестовая',
        problemText: 'Проблема'
      })
      .expect(400);
  });

  test('мастер не может создать заявку — 403', async () => {
    const masterAgent = request.agent(app);
    await masterAgent
      .post('/api/auth/login')
      .send({ username: 'master1', password: 'password' });

    await masterAgent
      .post('/api/requests')
      .send({
        clientName: 'Тест',
        phone: '+7 999 000 00 00',
        address: 'ул. Тестовая',
        problemText: 'Проблема'
      })
      .expect(403);
  });
});

describe('Создание и жизненный цикл заявки', () => {
  let dispAgent;
  let masterAgent;
  let requestId;

  beforeAll(async () => {
    dispAgent = request.agent(app);
    await dispAgent
      .post('/api/auth/login')
      .send({ username: 'dispatcher', password: 'password' });

    masterAgent = request.agent(app);
    await masterAgent
      .post('/api/auth/login')
      .send({ username: 'master1', password: 'password' });
  });

  test('создание новой заявки диспетчером', async () => {
    const res = await dispAgent
      .post('/api/requests')
      .send({
        clientName: 'Тестовый Клиент',
        phone: '+7 (999) 000-00-00',
        address: 'ул. Тестовая, д. 1',
        problemText: 'Тестовая проблема'
      })
      .expect(201);

    expect(res.body.status).toBe('new');
    expect(res.body.client_name).toBe('Тестовый Клиент');
    requestId = res.body.id;

    // Проверяем audit log
    const events = await db('events').where({ request_id: requestId });
    expect(events.length).toBe(1);
    expect(events[0].action).toBe('created');
  });

  test('назначение мастера', async () => {
    const res = await dispAgent
      .patch('/api/requests/' + requestId + '/assign')
      .send({ masterId: 2 })
      .expect(200);

    expect(res.body.status).toBe('assigned');
    expect(res.body.master_name).toBe('Петров Пётр');
  });

  test('повторное назначение на уже назначенную заявку — 409', async () => {
    await dispAgent
      .patch('/api/requests/' + requestId + '/assign')
      .send({ masterId: 3 })
      .expect(409);
  });

  test('мастер берёт заявку в работу', async () => {
    const res = await masterAgent
      .patch('/api/requests/' + requestId + '/take')
      .expect(200);

    expect(res.body.status).toBe('in_progress');
  });

  test('мастер завершает заявку', async () => {
    const res = await masterAgent
      .patch('/api/requests/' + requestId + '/complete')
      .expect(200);

    expect(res.body.status).toBe('done');
  });

  test('audit log содержит полную историю', async () => {
    const res = await dispAgent
      .get('/api/requests/' + requestId + '/events')
      .expect(200);

    expect(res.body.length).toBe(4); // created → assigned → taken → completed
    expect(res.body.map(e => e.action)).toEqual(['created', 'assigned', 'taken', 'completed']);
  });
});

describe('Защита от гонки (race condition)', () => {
  test('два одновременных "взять в работу" — один 200, один 409', async () => {
    // Диспетчер создаёт и назначает заявку
    const dispAgent = request.agent(app);
    await dispAgent
      .post('/api/auth/login')
      .send({ username: 'dispatcher', password: 'password' });

    const createRes = await dispAgent
      .post('/api/requests')
      .send({
        clientName: 'Гонка Тест',
        phone: '+7 (999) 111-11-11',
        address: 'ул. Гонки, д. 1',
        problemText: 'Тест конкурентного доступа'
      });

    const raceRequestId = createRes.body.id;

    await dispAgent
      .patch('/api/requests/' + raceRequestId + '/assign')
      .send({ masterId: 2 });

    // Две сессии одного мастера
    const master1 = request.agent(app);
    const master2 = request.agent(app);

    await master1.post('/api/auth/login').send({ username: 'master1', password: 'password' });
    await master2.post('/api/auth/login').send({ username: 'master1', password: 'password' });

    // Одновременные запросы
    const [res1, res2] = await Promise.all([
      master1.patch('/api/requests/' + raceRequestId + '/take'),
      master2.patch('/api/requests/' + raceRequestId + '/take')
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([200, 409]);

    // Итоговый статус — in_progress
    const checkRes = await master1.get('/api/requests');
    const updated = checkRes.body.find(r => r.id === raceRequestId);
    expect(updated.status).toBe('in_progress');
  });
});

describe('Отмена заявки', () => {
  test('диспетчер может отменить новую заявку', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ username: 'dispatcher', password: 'password' });

    const createRes = await agent
      .post('/api/requests')
      .send({
        clientName: 'Тест отмены',
        phone: '+7 (999) 333-33-33',
        address: 'ул. Отмены, д. 1',
        problemText: 'Будет отменена'
      });

    const res = await agent
      .patch('/api/requests/' + createRes.body.id + '/cancel')
      .expect(200);

    expect(res.body.status).toBe('canceled');
  });

  test('нельзя отменить заявку в работе — 409', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ username: 'dispatcher', password: 'password' });

    const createRes = await agent
      .post('/api/requests')
      .send({
        clientName: 'Тест отмены 2',
        phone: '+7 (999) 444-44-44',
        address: 'ул. Отмены, д. 2',
        problemText: 'В работе'
      });

    const reqId = createRes.body.id;

    // assigned
    await agent.patch('/api/requests/' + reqId + '/assign').send({ masterId: 2 });

    // in_progress
    const masterAgent = request.agent(app);
    await masterAgent.post('/api/auth/login').send({ username: 'master1', password: 'password' });
    await masterAgent.patch('/api/requests/' + reqId + '/take');

    // попытка отменить
    await agent
      .patch('/api/requests/' + reqId + '/cancel')
      .expect(409);
  });
});

describe('404 для несуществующих маршрутов', () => {
  test('несуществующий API-маршрут — 404', async () => {
    const res = await request(app)
      .get('/api/nonexistent')
      .expect(404);

    expect(res.body.error).toBeDefined();
  });
});
