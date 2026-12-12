const PDFDocument = require('pdfkit');

const money = (n) => Number(n).toFixed(2);

function formatDate(value) {
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Builds the invoice PDF and returns the document (caller pipes it to the response).
// Note: the standard PDF fonts cannot print the rupee symbol, so we write "Rs."
function createInvoice(bill, shopName) {
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  const left = 50;
  const right = 545;

  // Header
  doc.font('Helvetica-Bold').fontSize(22).text(shopName, left, 50);
  doc.font('Helvetica').fontSize(10).fillColor('#555555').text('Tax Invoice', left, 78);
  doc.fillColor('#000000');

  doc.font('Helvetica-Bold').fontSize(10)
    .text(`Invoice No: #${bill.id}`, 350, 55, { width: 195, align: 'right' });
  doc.font('Helvetica')
    .text(`Date: ${formatDate(bill.created_at)}`, 350, 70, { width: 195, align: 'right' });

  doc.moveTo(left, 100).lineTo(right, 100).strokeColor('#cccccc').stroke();

  // Customer and staff
  doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10).text('Billed to', left, 115);
  doc.font('Helvetica').text(bill.customer_name || 'Walk-in customer', left, 130);
  if (bill.customer_phone) doc.text(`Phone: ${bill.customer_phone}`, left, 144);
  doc.text(`Billed by: ${bill.created_by_name}`, 350, 115, { width: 195, align: 'right' });

  // Table header
  let y = 180;
  doc.rect(left, y, right - left, 22).fill('#f0f0f0');
  doc.fillColor('#000000').font('Helvetica-Bold').fontSize(9);
  doc.text('#', 55, y + 7, { width: 20 });
  doc.text('Item', 80, y + 7, { width: 210 });
  doc.text('Qty', 295, y + 7, { width: 40, align: 'right' });
  doc.text('Rate', 340, y + 7, { width: 65, align: 'right' });
  doc.text('GST %', 410, y + 7, { width: 50, align: 'right' });
  doc.text('Amount', 465, y + 7, { width: 75, align: 'right' });

  // Rows
  y += 30;
  doc.font('Helvetica').fontSize(9);
  bill.items.forEach((item, i) => {
    if (y > 700) {
      doc.addPage();
      y = 50;
    }
    doc.text(String(i + 1), 55, y, { width: 20 });
    doc.text(item.product_name, 80, y, { width: 210, height: 12, ellipsis: true });
    doc.text(String(item.quantity), 295, y, { width: 40, align: 'right' });
    doc.text(money(item.unit_price), 340, y, { width: 65, align: 'right' });
    doc.text(`${Number(item.gst_percent)}%`, 410, y, { width: 50, align: 'right' });
    doc.text(money(item.line_total), 465, y, { width: 75, align: 'right' });
    y += 22;
  });

  doc.moveTo(left, y).lineTo(right, y).strokeColor('#cccccc').stroke();

  // Totals
  y += 15;
  if (y > 680) {
    doc.addPage();
    y = 50;
  }
  doc.font('Helvetica').fontSize(10);
  doc.text('Subtotal', 340, y, { width: 120, align: 'right' });
  doc.text(`Rs. ${money(bill.subtotal)}`, 465, y, { width: 75, align: 'right' });
  y += 18;
  doc.text('GST', 340, y, { width: 120, align: 'right' });
  doc.text(`Rs. ${money(bill.gst_total)}`, 465, y, { width: 75, align: 'right' });
  y += 22;
  doc.font('Helvetica-Bold').fontSize(12);
  doc.text('Grand Total', 340, y, { width: 120, align: 'right' });
  doc.text(`Rs. ${money(bill.grand_total)}`, 465, y, { width: 75, align: 'right' });

  // Footer
  doc.font('Helvetica').fontSize(9).fillColor('#777777')
    .text('Thank you for shopping with us!', left, y + 60, { width: right - left, align: 'center' });

  return doc;
}

module.exports = { createInvoice };
