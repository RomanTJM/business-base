exports.seed = async function (knex) {
  // Идемпотентный сид: вставляем только если таблица пуста
  const count = await knex('users').count('* as cnt').first();
  if (count.cnt > 0) return;

  await knex('users').insert([
    { id: 1, username: 'dispatcher', password: 'password', name: 'Иванов Иван', role: 'dispatcher' },
    { id: 2, username: 'master1', password: 'password', name: 'Петров Пётр', role: 'master' },
    { id: 3, username: 'master2', password: 'password', name: 'Сидоров Сидор', role: 'master' }
  ]);

  const now = new Date().toISOString().split('T')[0];

  await knex('requests').insert([
    {
      id: 1,
      client_name: 'Козлов Андрей',
      phone: '+7 (999) 111-22-33',
      address: 'ул. Ленина, д. 10, кв. 5',
      problem_text: 'Течёт кран на кухне',
      status: 'new',
      created_at: now,
      updated_at: now
    },
    {
      id: 2,
      client_name: 'Морозова Елена',
      phone: '+7 (999) 444-55-66',
      address: 'пр. Мира, д. 25, кв. 12',
      problem_text: 'Не работает розетка в спальне',
      status: 'assigned',
      assigned_to: 2,
      created_at: now,
      updated_at: now
    },
    {
      id: 3,
      client_name: 'Волков Дмитрий',
      phone: '+7 (999) 777-88-99',
      address: 'ул. Гагарина, д. 3, кв. 8',
      problem_text: 'Засор в ванной',
      status: 'in_progress',
      assigned_to: 2,
      created_at: now,
      updated_at: now
    },
    {
      id: 4,
      client_name: 'Новикова Ольга',
      phone: '+7 (999) 222-33-44',
      address: 'ул. Пушкина, д. 7, кв. 15',
      problem_text: 'Замена замка входной двери',
      status: 'done',
      assigned_to: 3,
      created_at: now,
      updated_at: now
    },
    {
      id: 5,
      client_name: 'Соколов Михаил',
      phone: '+7 (999) 555-66-77',
      address: 'ул. Чехова, д. 18, кв. 3',
      problem_text: 'Скрипит дверь балкона',
      status: 'new',
      created_at: now,
      updated_at: now
    }
  ]);

  // Audit log для предзаполненных заявок
  await knex('events').insert([
    // Заявка 1: new
    { request_id: 1, action: 'created', new_status: 'new', user_id: 1, user_name: 'Иванов Иван', details: 'Заявка создана', created_at: now },

    // Заявка 2: new → assigned
    { request_id: 2, action: 'created', new_status: 'new', user_id: 1, user_name: 'Иванов Иван', details: 'Заявка создана', created_at: now },
    { request_id: 2, action: 'assigned', old_status: 'new', new_status: 'assigned', user_id: 1, user_name: 'Иванов Иван', details: 'Назначен мастер: Петров Пётр', created_at: now },

    // Заявка 3: new → assigned → in_progress
    { request_id: 3, action: 'created', new_status: 'new', user_id: 1, user_name: 'Иванов Иван', details: 'Заявка создана', created_at: now },
    { request_id: 3, action: 'assigned', old_status: 'new', new_status: 'assigned', user_id: 1, user_name: 'Иванов Иван', details: 'Назначен мастер: Петров Пётр', created_at: now },
    { request_id: 3, action: 'taken', old_status: 'assigned', new_status: 'in_progress', user_id: 2, user_name: 'Петров Пётр', details: 'Мастер взял заявку в работу', created_at: now },

    // Заявка 4: new → assigned → in_progress → done
    { request_id: 4, action: 'created', new_status: 'new', user_id: 1, user_name: 'Иванов Иван', details: 'Заявка создана', created_at: now },
    { request_id: 4, action: 'assigned', old_status: 'new', new_status: 'assigned', user_id: 1, user_name: 'Иванов Иван', details: 'Назначен мастер: Сидоров Сидор', created_at: now },
    { request_id: 4, action: 'taken', old_status: 'assigned', new_status: 'in_progress', user_id: 3, user_name: 'Сидоров Сидор', details: 'Мастер взял заявку в работу', created_at: now },
    { request_id: 4, action: 'completed', old_status: 'in_progress', new_status: 'done', user_id: 3, user_name: 'Сидоров Сидор', details: 'Заявка завершена', created_at: now },

    // Заявка 5: new
    { request_id: 5, action: 'created', new_status: 'new', user_id: 1, user_name: 'Иванов Иван', details: 'Заявка создана', created_at: now }
  ]);
};
