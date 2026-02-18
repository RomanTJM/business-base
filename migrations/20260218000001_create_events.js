exports.up = function (knex) {
  return knex.schema.createTable('events', (table) => {
    table.increments('id').primary();
    table.integer('request_id').notNullable().references('id').inTable('requests');
    table.string('action').notNullable();       // created, assigned, taken, completed, canceled
    table.string('old_status');
    table.string('new_status');
    table.integer('user_id').references('id').inTable('users');
    table.string('user_name');
    table.string('details');                     // дополнительная информация
    table.string('created_at').notNullable();
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('events');
};
