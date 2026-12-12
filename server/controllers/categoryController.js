const pool = require('../config/db');

// GET /api/categories
exports.getAll = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.name, COUNT(p.id) AS product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id
       GROUP BY c.id, c.name
       ORDER BY c.name`
    );
    res.json({ categories: rows });
  } catch (err) {
    next(err);
  }
};

// POST /api/categories  (admin)
exports.create = async (req, res, next) => {
  try {
    const name = (req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Category name is required' });

    const [result] = await pool.query('INSERT INTO categories (name) VALUES (?)', [name]);
    res.status(201).json({ category: { id: result.insertId, name } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Category already exists' });
    }
    next(err);
  }
};

// PUT /api/categories/:id  (admin)
exports.update = async (req, res, next) => {
  try {
    const name = (req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Category name is required' });

    const [result] = await pool.query('UPDATE categories SET name = ? WHERE id = ?', [
      name,
      req.params.id,
    ]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Category not found' });
    }
    res.json({ category: { id: Number(req.params.id), name } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Category already exists' });
    }
    next(err);
  }
};

// DELETE /api/categories/:id  (admin)
// Products in this category are kept; their category becomes empty (ON DELETE SET NULL).
exports.remove = async (req, res, next) => {
  try {
    const [result] = await pool.query('DELETE FROM categories WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Category not found' });
    }
    res.json({ message: 'Category deleted' });
  } catch (err) {
    next(err);
  }
};
