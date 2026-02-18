const knex = require('knex');
const config = require('./knexfile');
const fs = require('fs');
const path = require('path');

const dbDir = path.join(__dirname, 'db');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const env = process.env.NODE_ENV || 'development';
module.exports = knex(config[env]);
