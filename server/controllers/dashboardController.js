const pool = require('../config/db');

const num = (v) => Number(v) || 0;

// GET /api/dashboard/summary  (admin)
// Cards for the top of the dashboard: today, this month, stock alerts.
exports.summary = async (req, res, next) => {
  try {
    const [[today]] = await pool.query(
      `SELECT COUNT(*) AS bills, COALESCE(SUM(grand_total), 0) AS revenue
       FROM bills
       WHERE created_at >= CURDATE() AND created_at < CURDATE() + INTERVAL 1 DAY`
    );

    const [[month]] = await pool.query(
      `SELECT COUNT(*) AS bills,
              COALESCE(SUM(grand_total), 0) AS revenue,
              COALESCE(SUM(gst_total), 0) AS gst
       FROM bills
       WHERE created_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01')`
    );

    const [[stock]] = await pool.query(
      `SELECT COUNT(*) AS total_products,
              COALESCE(SUM(stock_qty <= low_stock_limit), 0) AS low_stock,
              COALESCE(SUM(expiry_date IS NOT NULL
                           AND expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)), 0) AS expiring_soon
       FROM products`
    );

    res.json({
      today: { bills: num(today.bills), revenue: num(today.revenue) },
      month: { bills: num(month.bills), revenue: num(month.revenue), gst: num(month.gst) },
      stock: {
        total_products: num(stock.total_products),
        low_stock: num(stock.low_stock),
        expiring_soon: num(stock.expiring_soon),
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/dashboard/sales-trend?days=7  (admin)
// Revenue per day for the last N days. Days with no sales are filled with 0
// so the chart on the frontend has no gaps.
exports.salesTrend = async (req, res, next) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days) || 7, 1), 90);

    const [[{ today }]] = await pool.query(
      "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today"
    );

    const [rows] = await pool.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day,
              COUNT(*) AS bills,
              SUM(grand_total) AS revenue
       FROM bills
       WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY day`,
      [days - 1]
    );
    const byDay = new Map(rows.map((r) => [r.day, r]));

    // Build the list of dates from the database's own "today" (avoids timezone mix-ups)
    const [y, m, d] = today.split('-').map(Number);
    const trend = [];
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10);
      const row = byDay.get(date);
      trend.push({ date, bills: row ? num(row.bills) : 0, revenue: row ? num(row.revenue) : 0 });
    }

    res.json({ days, trend });
  } catch (err) {
    next(err);
  }
};

// GET /api/dashboard/top-products?days=30&limit=5  (admin)
exports.topProducts = async (req, res, next) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days) || 30, 1), 365);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 5, 1), 20);

    const [rows] = await pool.query(
      `SELECT p.id, p.name,
              SUM(bi.quantity) AS qty_sold,
              SUM(bi.line_total) AS revenue
       FROM bill_items bi
       JOIN bills b ON b.id = bi.bill_id
       JOIN products p ON p.id = bi.product_id
       WHERE b.created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY p.id, p.name
       ORDER BY qty_sold DESC
       LIMIT ?`,
      [days, limit]
    );

    res.json({
      days,
      products: rows.map((r) => ({
        id: r.id,
        name: r.name,
        qty_sold: num(r.qty_sold),
        revenue: num(r.revenue),
      })),
    });
  } catch (err) {
    next(err);
  }
};
