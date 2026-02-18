const path = require('path');

const baseConfig = {
  client: 'better-sqlite3',
  useNullAsDefault: true,
  migrations: { directory: path.join(__dirname, 'migrations') },
  seeds: { directory: path.join(__dirname, 'seeds') }
};

module.exports = {
  development: {
    ...baseConfig,
    connection: { filename: path.join(__dirname, 'db', 'development.db') }
  },
  production: {
    ...baseConfig,
    connection: { filename: path.join(__dirname, 'db', 'production.db') }
  },
  test: {
    ...baseConfig,
    connection: { filename: path.join(__dirname, 'db', 'test.db') }
  }
};
