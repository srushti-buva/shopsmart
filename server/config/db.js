const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  // Send DATE columns (like expiry_date) as plain "YYYY-MM-DD" text, not JS Date objects
  dateStrings: ['DATE'],
});

module.exports = pool;
