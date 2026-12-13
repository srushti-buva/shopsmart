// Sets a new password for an existing user.
// Usage (from the server folder):   node scripts/resetPassword.js user@email.com NewPassword123
// It uses the same DB_* settings as the server, so it works for the local and the cloud database.

require('dotenv').config();
const bcrypt = require('bcrypt');
const pool = require('../config/db');

async function main() {
  const [email, newPassword] = process.argv.slice(2);

  if (!email || !newPassword) {
    console.log('Usage: node scripts/resetPassword.js user@email.com NewPassword123');
    process.exitCode = 1;
    return;
  }
  if (newPassword.length < 6) {
    console.log('Password must be at least 6 characters.');
    process.exitCode = 1;
    return;
  }

  const hash = await bcrypt.hash(newPassword, 10);
  const [result] = await pool.query('UPDATE users SET password_hash = ? WHERE email = ?', [hash, email]);

  if (result.affectedRows === 0) {
    const [users] = await pool.query('SELECT email, role FROM users ORDER BY id');
    console.log(`No user with email "${email}". Users in this database:`);
    users.forEach((u) => console.log(`  - ${u.email} (${u.role})`));
    process.exitCode = 1;
  } else {
    console.log(`Done. Password changed for ${email}.`);
  }
  await pool.end();
}

main().catch((err) => {
  console.error('Failed:', err.message);
  process.exit(1);
});
