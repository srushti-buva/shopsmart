// Creates the shopsmart database and all tables from database/schema.sql.
// Used once for the cloud database:   node scripts/initDb.js
// It uses the same DB_* settings as the server. Running it again is safe (tables are not overwritten).

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function main() {
  const schemaPath = path.join(__dirname, '..', '..', 'database', 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  // Remove "-- comment" lines, then split into single statements
  const statements = sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  // Connect WITHOUT a database name first, because the database may not exist yet
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ...(process.env.DB_SSL === 'true' && { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } }),
  });

  try {
    const dbName = process.env.DB_NAME || 'shopsmart';
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
    await conn.query(`USE \`${dbName}\``);

    for (const statement of statements) {
      // schema.sql has its own CREATE DATABASE / USE lines; we already did that above
      if (/^(CREATE DATABASE|USE)\b/i.test(statement)) continue;
      // Make re-runs safe
      const safe = statement.replace(/^CREATE TABLE\s+(?!IF NOT EXISTS)/i, 'CREATE TABLE IF NOT EXISTS ');
      try {
        await conn.query(safe);
      } catch (err) {
        // Re-running: the index may already exist
        if (err.code === 'ER_DUP_KEYNAME') continue;
        throw err;
      }
    }

    const [tables] = await conn.query('SHOW TABLES');
    console.log(`Done. Database "${dbName}" has ${tables.length} tables:`);
    console.log(tables.map((t) => '  - ' + Object.values(t)[0]).join('\n'));
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Could not set up the database:', err.message);
  process.exit(1);
});
