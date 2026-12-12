const pool = require('../config/db');
const { createInvoice } = require('../utils/invoicePdf');

// GET /api/bills/:id/invoice  -> downloads the bill as a PDF
// Admin can download any invoice; staff only the ones they created.
exports.invoice = async (req, res, next) => {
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
    if (!bill || (req.user.role !== 'admin' && bill.created_by !== req.user.id)) {
      return res.status(404).json({ message: 'Bill not found' });
    }

    const [items] = await pool.query(
      `SELECT p.name AS product_name, bi.quantity, bi.unit_price, bi.gst_percent, bi.line_total
       FROM bill_items bi
       JOIN products p ON p.id = bi.product_id
       WHERE bi.bill_id = ?`,
      [req.params.id]
    );

    const doc = createInvoice({ ...bill, items }, process.env.SHOP_NAME || 'ShopSmart');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="invoice-${bill.id}.pdf"`);
    doc.pipe(res);
    doc.end();
  } catch (err) {
    next(err);
  }
};
