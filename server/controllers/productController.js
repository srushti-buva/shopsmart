const pool = require('../config/db');

const BASE_SELECT = `
  SELECT p.*, c.name AS category_name, s.name AS supplier_name
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN suppliers s ON s.id = p.supplier_id`;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Validates and cleans the product body. Returns { error } or { data }.
function parseProduct(body) {
  const name = (body.name || '').trim();
  if (!name) return { error: 'Product name is required' };

  const price = Number(body.price);
  if (body.price === undefined || Number.isNaN(price) || price < 0) {
    return { error: 'Price must be a number >= 0' };
  }

  const gst = body.gst_percent === undefined ? 0 : Number(body.gst_percent);
  if (Number.isNaN(gst) || gst < 0 || gst > 100) {
    return { error: 'GST percent must be between 0 and 100' };
  }

  const stock = body.stock_qty === undefined ? 0 : Number(body.stock_qty);
  if (!Number.isInteger(stock) || stock < 0) {
    return { error: 'Stock quantity must be a whole number >= 0' };
  }

  const limit = body.low_stock_limit === undefined ? 10 : Number(body.low_stock_limit);
  if (!Number.isInteger(limit) || limit < 0) {
    return { error: 'Low stock limit must be a whole number >= 0' };
  }

  const expiry = body.expiry_date || null;
  if (expiry && !DATE_REGEX.test(expiry)) {
    return { error: 'Expiry date must be in YYYY-MM-DD format' };
  }

  return {
    data: {
      name,
      category_id: body.category_id || null,
      supplier_id: body.supplier_id || null,
      price,
      gst_percent: gst,
      stock_qty: stock,
      low_stock_limit: limit,
      expiry_date: expiry,
    },
  };
}

// GET /api/products?search=&category=&lowStock=true&expiring=30&page=1&limit=10
exports.list = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (req.query.search) {
      conditions.push('p.name LIKE ?');
      params.push(`%${req.query.search}%`);
    }
    if (req.query.category) {
      conditions.push('p.category_id = ?');
      params.push(Number(req.query.category));
    }
    if (req.query.lowStock === 'true') {
      conditions.push('p.stock_qty <= p.low_stock_limit');
    }
    if (req.query.expiring) {
      conditions.push(
        'p.expiry_date IS NOT NULL AND p.expiry_date <= DATE_ADD(CURDATE(), INTERVAL ? DAY)'
      );
      params.push(Number(req.query.expiring));
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM products p ${where}`,
      params
    );

    const [products] = await pool.query(
      `${BASE_SELECT} ${where} ORDER BY p.created_at DESC, p.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      products,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/products/low-stock
exports.lowStock = async (req, res, next) => {
  try {
    const [products] = await pool.query(
      `${BASE_SELECT} WHERE p.stock_qty <= p.low_stock_limit ORDER BY p.stock_qty ASC`
    );
    res.json({ count: products.length, products });
  } catch (err) {
    next(err);
  }
};

// GET /api/products/:id
exports.getOne = async (req, res, next) => {
  try {
    const [rows] = await pool.query(`${BASE_SELECT} WHERE p.id = ?`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ message: 'Product not found' });
    res.json({ product: rows[0] });
  } catch (err) {
    next(err);
  }
};

// POST /api/products  (admin)
// If the product starts with stock, that is logged as a 'purchase' movement.
exports.create = async (req, res, next) => {
  const { error, data } = parseProduct(req.body);
  if (error) return res.status(400).json({ message: error });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO products
        (name, category_id, supplier_id, price, gst_percent, stock_qty, low_stock_limit, expiry_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.name,
        data.category_id,
        data.supplier_id,
        data.price,
        data.gst_percent,
        data.stock_qty,
        data.low_stock_limit,
        data.expiry_date,
      ]
    );

    if (data.stock_qty > 0) {
      await conn.query(
        `INSERT INTO stock_movements (product_id, change_qty, reason, created_by)
         VALUES (?, ?, 'purchase', ?)`,
        [result.insertId, data.stock_qty, req.user.id]
      );
    }

    await conn.commit();
    res.status(201).json({ product: { id: result.insertId, ...data } });
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ message: 'Invalid category or supplier' });
    }
    next(err);
  } finally {
    conn.release();
  }
};

// PUT /api/products/:id  (admin)
// Stock is changed only through POST /:id/stock so every change is logged.
exports.update = async (req, res, next) => {
  try {
    const { error, data } = parseProduct({ ...req.body, stock_qty: 0 });
    if (error) return res.status(400).json({ message: error });

    const [result] = await pool.query(
      `UPDATE products
       SET name = ?, category_id = ?, supplier_id = ?, price = ?, gst_percent = ?,
           low_stock_limit = ?, expiry_date = ?
       WHERE id = ?`,
      [
        data.name,
        data.category_id,
        data.supplier_id,
        data.price,
        data.gst_percent,
        data.low_stock_limit,
        data.expiry_date,
        req.params.id,
      ]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json({ message: 'Product updated' });
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ message: 'Invalid category or supplier' });
    }
    next(err);
  }
};

// DELETE /api/products/:id  (admin)
exports.remove = async (req, res, next) => {
  try {
    const [result] = await pool.query('DELETE FROM products WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json({ message: 'Product deleted' });
  } catch (err) {
    // Products already used in bills or stock history cannot be deleted
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({
        message: 'Product is used in bills or stock history and cannot be deleted',
      });
    }
    next(err);
  }
};

// POST /api/products/:id/stock  (admin)
// Body: { "change_qty": 20, "reason": "purchase" }  (negative number reduces stock)
// Stock update + movement log happen in ONE transaction.
exports.adjustStock = async (req, res, next) => {
  const change = Number(req.body.change_qty);
  const reason = req.body.reason;

  if (!Number.isInteger(change) || change === 0) {
    return res.status(400).json({ message: 'change_qty must be a non-zero whole number' });
  }
  if (!['purchase', 'adjustment'].includes(reason)) {
    return res.status(400).json({ message: "reason must be 'purchase' or 'adjustment'" });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // FOR UPDATE locks the row so two requests cannot change stock at the same time
    const [rows] = await conn.query(
      'SELECT stock_qty FROM products WHERE id = ? FOR UPDATE',
      [req.params.id]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ message: 'Product not found' });
    }

    const newQty = rows[0].stock_qty + change;
    if (newQty < 0) {
      await conn.rollback();
      return res.status(400).json({ message: 'Stock cannot go below zero' });
    }

    await conn.query('UPDATE products SET stock_qty = ? WHERE id = ?', [newQty, req.params.id]);
    await conn.query(
      `INSERT INTO stock_movements (product_id, change_qty, reason, created_by)
       VALUES (?, ?, ?, ?)`,
      [req.params.id, change, reason, req.user.id]
    );

    await conn.commit();
    res.json({ message: 'Stock updated', stock_qty: newQty });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};
