// Fills the database with realistic demo data: products, customers and 30 days of bills.
// Run once from the server folder:   node scripts/seedDemo.js
// Run again anyway with:              node scripts/seedDemo.js --force
//
// It only ADDS data. Your existing products, bills and users are not changed.
// Everything runs in one transaction, so if anything fails, nothing is saved.

require('dotenv').config();
const bcrypt = require('bcrypt');
const pool = require('../config/db');

// ---- tiny seeded random generator, so the demo data looks the same every time ----
let seed = 20261212;
function random() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randInt = (min, max) => Math.floor(random() * (max - min + 1)) + min;

// ---- demo catalogue ----
// weight = how often it is sold, stock = stock left now, expiry = days from today (null = none)
const CATALOGUE = [
  { name: 'Gulab Jamun 1kg', category: 'Sweets', price: 280, gst: 5, weight: 10, stock: 24, low: 10, expiry: null },
  { name: 'Rasgulla 1kg', category: 'Sweets', price: 260, gst: 5, weight: 8, stock: 18, low: 10, expiry: null },
  { name: 'Motichur Ladoo 500g', category: 'Sweets', price: 240, gst: 5, weight: 9, stock: 30, low: 10, expiry: null },
  { name: 'Besan Ladoo 500g', category: 'Sweets', price: 220, gst: 5, weight: 6, stock: 22, low: 10, expiry: null },
  { name: 'Jalebi 500g', category: 'Sweets', price: 160, gst: 5, weight: 9, stock: 16, low: 8, expiry: null },
  { name: 'Soan Papdi 250g', category: 'Sweets', price: 120, gst: 5, weight: 4, stock: 4, low: 10, expiry: null },
  { name: 'Peda 500g', category: 'Sweets', price: 300, gst: 5, weight: 5, stock: 6, low: 10, expiry: null },
  { name: 'Chakli 250g', category: 'Snacks', price: 90, gst: 12, weight: 7, stock: 40, low: 12, expiry: 75 },
  { name: 'Bhakarwadi 250g', category: 'Snacks', price: 110, gst: 12, weight: 6, stock: 35, low: 12, expiry: 60 },
  { name: 'Farsan Mix 500g', category: 'Snacks', price: 150, gst: 12, weight: 5, stock: 28, low: 10, expiry: 90 },
  { name: 'Chivda 500g', category: 'Snacks', price: 130, gst: 12, weight: 5, stock: 26, low: 10, expiry: 45 },
  { name: 'Fruit Cake 500g', category: 'Bakery', price: 320, gst: 18, weight: 3, stock: 9, low: 5, expiry: 6 },
  { name: 'Butter Cookies 250g', category: 'Bakery', price: 140, gst: 18, weight: 5, stock: 33, low: 10, expiry: 50 },
  { name: 'Wheat Bread 400g', category: 'Bakery', price: 45, gst: 0, weight: 8, stock: 12, low: 8, expiry: -1 },
  { name: 'Sweet Lassi 200ml', category: 'Beverages', price: 40, gst: 12, weight: 7, stock: 20, low: 10, expiry: 3 },
  { name: 'Masala Chaas 200ml', category: 'Beverages', price: 25, gst: 12, weight: 6, stock: 25, low: 10, expiry: 4 },
];

const CUSTOMERS = [
  ['Ramesh Patil', '9876500011'],
  ['Sunita Jadhav', '9876500012'],
  ['Amit Kulkarni', '9876500013'],
  ['Pooja Shinde', '9876500014'],
  ['Vikas More', '9876500015'],
  ['Anita Deshmukh', '9876500016'],
  ['Santosh Pawar', '9876500017'],
  ['Meera Joshi', '9876500018'],
];

// Date helpers that work on plain "YYYY-MM-DD" text, so the result does not depend on
// the time zone of the computer running this script.
const pad = (n) => String(n).padStart(2, '0');
function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
const weekdayOf = (dateStr) => new Date(`${dateStr}T00:00:00Z`).getUTCDay();

const toPaise = (n) => Math.round(Number(n) * 100);
const fromPaise = (p) => p / 100;

function pickWeighted(items) {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = random() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

async function main() {
  const force = process.argv.includes('--force');
  const conn = await pool.getConnection();

  try {
    const [admins] = await conn.query("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
    if (admins.length === 0) {
      console.log('No admin user found. Register the first user in the app (or via the API) and run this again.');
      return;
    }
    const adminId = admins[0].id;

    const [already] = await conn.query('SELECT id FROM products WHERE name = ?', [CATALOGUE[0].name]);
    if (already.length > 0 && !force) {
      console.log('Demo data seems to be there already. Run with --force to add it again.');
      return;
    }

    await conn.beginTransaction();

    // "Today" and "now" as the database sees them (so demo bills line up with the dashboard)
    const [[clock]] = await conn.query(
      "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today, HOUR(NOW()) AS hour, MINUTE(NOW()) AS minute"
    );
    const today = clock.today;

    // ---- demo staff user (so the staff role can be shown in a demo) ----
    let [staffRows] = await conn.query('SELECT id FROM users WHERE email = ?', ['staff@shopsmart.com']);
    if (staffRows.length === 0) {
      const hash = await bcrypt.hash('staff123', 10);
      await conn.query(
        "INSERT INTO users (name, email, password_hash, role) VALUES ('Demo Staff', 'staff@shopsmart.com', ?, 'staff')",
        [hash]
      );
      [staffRows] = await conn.query('SELECT id FROM users WHERE email = ?', ['staff@shopsmart.com']);
    }
    const staffId = staffRows[0].id;

    // ---- categories ----
    const categoryNames = [...new Set(CATALOGUE.map((p) => p.category))];
    for (const name of categoryNames) {
      await conn.query('INSERT IGNORE INTO categories (name) VALUES (?)', [name]);
    }
    const [catRows] = await conn.query('SELECT id, name FROM categories WHERE name IN (?)', [categoryNames]);
    const categoryId = Object.fromEntries(catRows.map((c) => [c.name, c.id]));

    // ---- products (stock is set at the end, once we know how much was sold) ----
    const products = [];
    for (const p of CATALOGUE) {
      const expiry = p.expiry === null ? null : addDays(today, p.expiry);
      const [res] = await conn.query(
        `INSERT INTO products (name, category_id, price, gst_percent, stock_qty, low_stock_limit, expiry_date)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
        [p.name, categoryId[p.category], p.price, p.gst, p.low, expiry]
      );
      products.push({ ...p, id: res.insertId, sold: 0 });
    }

    // ---- customers ----
    const customerIds = [];
    for (const [name, phone] of CUSTOMERS) {
      const [existing] = await conn.query('SELECT id FROM customers WHERE phone = ?', [phone]);
      if (existing.length > 0) {
        customerIds.push(existing[0].id);
      } else {
        const [res] = await conn.query('INSERT INTO customers (name, phone) VALUES (?, ?)', [name, phone]);
        customerIds.push(res.insertId);
      }
    }

    // ---- build 30 days of bills in memory ----
    const bills = [];
    for (let daysAgo = 29; daysAgo >= 0; daysAgo--) {
      const dateStr = addDays(today, -daysAgo);
      const weekday = weekdayOf(dateStr);
      const weekend = weekday === 0 || weekday === 6;
      const count = weekend ? randInt(5, 9) : randInt(2, 5);

      for (let n = 0; n < count; n++) {
        const lastHour = daysAgo === 0 ? Math.min(20, clock.hour) : 20;
        if (lastHour < 9) continue; // today, but the shop "opens" later than now
        const hh = randInt(9, lastHour);
        const mm = randInt(0, 59);
        const ss = randInt(0, 59);
        // do not create bills in the future
        if (daysAgo === 0 && (hh > clock.hour || (hh === clock.hour && mm >= clock.minute))) continue;
        const when = `${dateStr} ${pad(hh)}:${pad(mm)}:${pad(ss)}`;

        // 1 to 4 different products per bill
        const chosen = new Map();
        const lines = randInt(1, 4);
        for (let i = 0; i < lines; i++) {
          const p = pickWeighted(products);
          chosen.set(p.id, (chosen.get(p.id) || 0) + randInt(1, p.price < 60 ? 4 : 3));
        }

        let subtotalP = 0;
        let gstP = 0;
        const items = [];
        for (const [productId, qty] of chosen) {
          const p = products.find((x) => x.id === productId);
          const baseP = toPaise(p.price) * qty;
          const lineGstP = Math.round((baseP * p.gst) / 100);
          subtotalP += baseP;
          gstP += lineGstP;
          p.sold += qty;
          items.push({ productId, qty, price: p.price, gst: p.gst, lineTotal: fromPaise(baseP + lineGstP) });
        }

        bills.push({
          when,
          items,
          subtotal: fromPaise(subtotalP),
          gst: fromPaise(gstP),
          total: fromPaise(subtotalP + gstP),
          customerId: random() < 0.45 ? customerIds[randInt(0, customerIds.length - 1)] : null,
          createdBy: random() < 0.6 ? adminId : staffId,
        });
      }
    }

    // ---- stock: opening purchase (30 days ago) = sold + stock left now ----
    const thirtyDaysAgo = `${addDays(today, -30)} 09:00:00`;
    for (const p of products) {
      await conn.query('UPDATE products SET stock_qty = ? WHERE id = ?', [p.stock, p.id]);
      await conn.query(
        `INSERT INTO stock_movements (product_id, change_qty, reason, created_by, created_at)
         VALUES (?, ?, 'purchase', ?, ?)`,
        [p.id, p.sold + p.stock, adminId, thirtyDaysAgo]
      );
    }

    // ---- save the bills ----
    for (const b of bills) {
      const [res] = await conn.query(
        `INSERT INTO bills (customer_id, created_by, subtotal, gst_total, grand_total, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [b.customerId, b.createdBy, b.subtotal, b.gst, b.total, b.when]
      );
      for (const it of b.items) {
        await conn.query(
          `INSERT INTO bill_items (bill_id, product_id, quantity, unit_price, gst_percent, line_total)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [res.insertId, it.productId, it.qty, it.price, it.gst, it.lineTotal]
        );
        await conn.query(
          `INSERT INTO stock_movements (product_id, change_qty, reason, created_by, created_at)
           VALUES (?, ?, 'sale', ?, ?)`,
          [it.productId, -it.qty, b.createdBy, b.when]
        );
      }
    }

    await conn.commit();

    const revenue = bills.reduce((s, b) => s + b.total, 0);
    console.log(`Done. Added ${products.length} products, ${customerIds.length} customers and ${bills.length} bills.`);
    console.log(`Revenue over the last 30 days: Rs. ${revenue.toFixed(2)}`);
    console.log('Demo staff login:  staff@shopsmart.com / staff123');
  } catch (err) {
    await conn.rollback();
    console.error('Seeding failed, nothing was saved:', err.message);
    process.exitCode = 1;
  } finally {
    conn.release();
    await pool.end();
  }
}

main();
