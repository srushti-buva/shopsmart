const pool = require('../config/db');

// Money is calculated in paise (integers) to avoid floating point errors like 0.1 + 0.2
const toPaise = (n) => Math.round(Number(n) * 100);
const fromPaise = (p) => p / 100;

// POST /api/bills  (admin + staff)
// Body: { "customer": { "name": "Ramesh", "phone": "98..." }, "items": [ { "product_id": 1, "quantity": 2 } ] }
// Everything below runs in ONE transaction: if any step fails, nothing is saved.
exports.create = async (req, res, next) => {
  const { items, customer, customer_id } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Add at least one item to the bill' });
  }

  // Validate items and merge duplicates (same product added twice)
  const qtyById = new Map();
  for (const item of items) {
    const productId = Number(item.product_id);
    const qty = Number(item.quantity);
    if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({
        message: 'Each item needs a valid product_id and a whole-number quantity greater than 0',
      });
    }
    qtyById.set(productId, (qtyById.get(productId) || 0) + qty);
  }
  const ids = [...qtyById.keys()].sort((a, b) => a - b);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Lock the product rows so two bills cannot sell the same last item together.
    // ORDER BY id keeps the lock order the same for everyone (prevents deadlocks).
    const [products] = await conn.query(
      `SELECT id, name, price, gst_percent, stock_qty
       FROM products WHERE id IN (?) ORDER BY id FOR UPDATE`,
      [ids]
    );

    if (products.length !== ids.length) {
      await conn.rollback();
      return res.status(404).json({ message: 'One or more products were not found' });
    }

    // Check stock and calculate every line
    const lines = [];
    let subtotalP = 0;
    let gstTotalP = 0;

    for (const p of products) {
      const qty = qtyById.get(p.id);
      if (p.stock_qty < qty) {
        await conn.rollback();
        return res.status(400).json({
          message: `Not enough stock for ${p.name}. Available: ${p.stock_qty}, requested: ${qty}`,
        });
      }
      const unitP = toPaise(p.price);
      const baseP = unitP * qty;
      const gstP = Math.round((baseP * Number(p.gst_percent)) / 100);

      subtotalP += baseP;
      gstTotalP += gstP;
      lines.push({
        product_id: p.id,
        product_name: p.name,
        quantity: qty,
        unit_price: fromPaise(unitP),
        gst_percent: Number(p.gst_percent),
        line_total: fromPaise(baseP + gstP),
      });
    }

    // Find or create the customer (optional)
    let customerId = null;
    if (customer_id) {
      const [found] = await conn.query('SELECT id FROM customers WHERE id = ?', [customer_id]);
      if (found.length === 0) {
        await conn.rollback();
        return res.status(400).json({ message: 'Customer not found' });
      }
      customerId = found[0].id;
    } else if (customer && customer.name && customer.name.trim()) {
      const name = customer.name.trim();
      const phone = customer.phone ? String(customer.phone).trim() : null;

      if (phone) {
        const [existing] = await conn.query('SELECT id FROM customers WHERE phone = ? LIMIT 1', [phone]);
        if (existing.length > 0) customerId = existing[0].id;
      }
      if (!customerId) {
        const [created] = await conn.query(
          'INSERT INTO customers (name, phone) VALUES (?, ?)',
          [name, phone]
        );
        customerId = created.insertId;
      }
    }

    // Save the bill
    const [billResult] = await conn.query(
      `INSERT INTO bills (customer_id, created_by, subtotal, gst_total, grand_total)
       VALUES (?, ?, ?, ?, ?)`,
      [customerId, req.user.id, fromPaise(subtotalP), fromPaise(gstTotalP), fromPaise(subtotalP + gstTotalP)]
    );
    const billId = billResult.insertId;

    // Save items, reduce stock and log the movement
    for (const line of lines) {
      await conn.query(
        `INSERT INTO bill_items (bill_id, product_id, quantity, unit_price, gst_percent, line_total)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [billId, line.product_id, line.quantity, line.unit_price, line.gst_percent, line.line_total]
      );
      await conn.query('UPDATE products SET stock_qty = stock_qty - ? WHERE id = ?', [
        line.quantity,
        line.product_id,
      ]);
      await conn.query(
        `INSERT INTO stock_movements (product_id, change_qty, reason, created_by)
         VALUES (?, ?, 'sale', ?)`,
        [line.product_id, -line.quantity, req.user.id]
      );
    }

    await conn.commit();

    res.status(201).json({
      bill: {
        id: billId,
        customer_id: customerId,
        subtotal: fromPaise(subtotalP),
        gst_total: fromPaise(gstTotalP),
        grand_total: fromPaise(subtotalP + gstTotalP),
        items: lines,
      },
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};

// GET /api/bills?page=1&limit=10&from=2026-12-01&to=2026-12-31
// Admin sees all bills. Staff sees only the bills they created.
exports.list = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (req.user.role !== 'admin') {
      conditions.push('b.created_by = ?');
      params.push(req.user.id);
    }
    if (req.query.from) {
      conditions.push('b.created_at >= ?');
      params.push(req.query.from);
    }
    if (req.query.to) {
      conditions.push('b.created_at < DATE_ADD(?, INTERVAL 1 DAY)');
      params.push(req.query.to);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM bills b ${where}`,
      params
    );

    const [bills] = await pool.query(
      `SELECT b.id, b.subtotal, b.gst_total, b.grand_total, b.created_at,
              c.name AS customer_name, u.name AS created_by_name
       FROM bills b
       LEFT JOIN customers c ON c.id = b.customer_id
       JOIN users u ON u.id = b.created_by
       ${where}
       ORDER BY b.created_at DESC, b.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      bills,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/bills/:id
exports.getOne = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT b.*, c.name AS customer_name, c.phone AS customer_phone, u.name AS created_by_name
       FROM bills b
       LEFT JOIN customers c ON c.id = b.customer_id
       JOIN users u ON u.id = b.created_by
       WHERE b.id = ?`,
      [req.params.id]
    );

    const bill = rows[0];
    // Staff cannot open other people's bills; we answer 404 so it does not reveal the bill exists
    if (!bill || (req.user.role !== 'admin' && bill.created_by !== req.user.id)) {
      return res.status(404).json({ message: 'Bill not found' });
    }

    const [items] = await pool.query(
      `SELECT bi.product_id, p.name AS product_name, bi.quantity, bi.unit_price,
              bi.gst_percent, bi.line_total
       FROM bill_items bi
       JOIN products p ON p.id = bi.product_id
       WHERE bi.bill_id = ?`,
      [req.params.id]
    );

    res.json({ bill: { ...bill, items } });
  } catch (err) {
    next(err);
  }
};
