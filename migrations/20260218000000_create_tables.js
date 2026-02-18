exports.up = function (knex) {
  return knex.schema
    .createTable('users', (table) => {
      table.increments('id').primary();
      table.string('username').notNullable().unique();
      table.string('password').notNullable();
      table.string('name').notNullable();
      table.string('role').notNullable(); // dispatcher | master
    })
    .createTable('requests', (table) => {
      table.increments('id').primary();
      table.string('client_name').notNullable();
      table.string('phone').notNullable();
      table.string('address').notNullable();
      table.text('problem_text').notNullable();
      table.string('status').notNullable().defaultTo('new');
      table.integer('assigned_to').references('id').inTable('users');
      table.string('created_at').notNullable();
      table.string('updated_at').notNullable();
    });
};

exports.down = function (knex) {
  return knex.schema
    .dropTableIfExists('requests')
    .dropTableIfExists('users');
};
