const mysql = require('mysql2/promise');
require('dotenv').config();

// Optional settings, used when the database is in the cloud:
//   DB_PORT      default 3306 (TiDB Cloud uses 4000)
//   DB_SSL       set to "true" for cloud databases (they require an encrypted connection)
//   DB_TIMEZONE  e.g. "+05:30" so "today" on the dashboard means today in India, not UTC
const TIMEZONE = process.env.DB_TIMEZONE;
if (TIMEZONE && !/^[+-]\d{2}:\d{2}$/.test(TIMEZONE)) {
  throw new Error('DB_TIMEZONE must look like +05:30');
}

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  // Send DATE columns (like expiry_date) as plain "YYYY-MM-DD" text, not JS Date objects
  dateStrings: ['DATE'],
  ...(process.env.DB_SSL === 'true' && { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } }),
  ...(TIMEZONE && { timezone: TIMEZONE }),
});

// Make the database itself use the same time zone for CURDATE(), NOW() and timestamps
if (TIMEZONE) {
  pool.pool.on('connection', (connection) => {
    connection.query(`SET time_zone = '${TIMEZONE}'`);
  });
}

module.exports = pool;
