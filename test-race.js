/**
 * Скрипт для ручной проверки гонки (race condition).
 * Запускать при работающем сервере: node test-race.js
 */
const http = require('http');

const BASE = 'http://localhost:3000';

function httpRequest(method, path, body, cookie) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { Cookie: cookie } : {})
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data), headers: res.headers });
        } catch {
          resolve({ status: res.statusCode, body: data, headers: res.headers });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function getCookie(response) {
  const raw = response.headers['set-cookie'];
  if (!raw) return '';
  return raw[0].split(';')[0];
}

async function main() {
  console.log('=== Тест гонки: одновременное "Взять в работу" ===\n');

  // 1. Авторизация диспетчера
  const loginDisp = await httpRequest('POST', '/api/auth/login', {
    username: 'dispatcher',
    password: 'password'
  });
  const dispCookie = getCookie(loginDisp);
  console.log('1. Диспетчер авторизован');

  // 2. Создание заявки
  const createRes = await httpRequest('POST', '/api/requests', {
    clientName: 'Тест Гонки',
    phone: '+7 (999) 999-99-99',
    address: 'ул. Тестовая, д. 1',
    problemText: 'Проверка конкурентного доступа'
  }, dispCookie);
  const requestId = createRes.body.id;
  console.log('2. Создана заявка #' + requestId);

  // 3. Назначение мастера
  await httpRequest('PATCH', '/api/requests/' + requestId + '/assign', { masterId: 2 }, dispCookie);
  console.log('3. Заявка назначена мастеру master1');

  // 4. Две сессии мастера
  const loginM1 = await httpRequest('POST', '/api/auth/login', {
    username: 'master1',
    password: 'password'
  });
  const cookie1 = getCookie(loginM1);

  const loginM2 = await httpRequest('POST', '/api/auth/login', {
    username: 'master1',
    password: 'password'
  });
  const cookie2 = getCookie(loginM2);
  console.log('4. Мастер авторизован в двух сессиях');

  // 5. Два одновременных запроса
  console.log('5. Отправляем два одновременных запроса "Взять в работу"...\n');

  const [res1, res2] = await Promise.all([
    httpRequest('PATCH', '/api/requests/' + requestId + '/take', null, cookie1),
    httpRequest('PATCH', '/api/requests/' + requestId + '/take', null, cookie2)
  ]);

  console.log('   Запрос 1: HTTP ' + res1.status + ' — ' + (res1.status === 200 ? 'УСПЕХ' : (res1.body.error || 'ОШИБКА')));
  console.log('   Запрос 2: HTTP ' + res2.status + ' — ' + (res2.status === 200 ? 'УСПЕХ' : (res2.body.error || 'ОШИБКА')));

  const success = [res1.status, res2.status].filter(s => s === 200).length;
  const conflict = [res1.status, res2.status].filter(s => s === 409).length;

  console.log('\n=== Результат: ' + success + ' успешный, ' + conflict + ' отклонённый ===');

  if (success === 1 && conflict === 1) {
    console.log('✅ Тест пройден! Гонка обработана корректно.');
  } else {
    console.log('❌ Тест не пройден!');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Ошибка:', err.message);
  process.exit(1);
});
