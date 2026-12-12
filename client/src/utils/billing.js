// Bill maths in paise (whole numbers), exactly like the server, so the preview
// on screen always matches the saved bill.
export const toPaise = (n) => Math.round(Number(n) * 100);
export const fromPaise = (p) => p / 100;

export function calcLine(item) {
  const base = toPaise(item.price) * item.quantity;
  const gst = Math.round((base * Number(item.gst_percent)) / 100);
  return { base, gst, total: base + gst };
}

export function calcTotals(cart) {
  let subtotal = 0;
  let gst = 0;
  for (const item of cart) {
    const line = calcLine(item);
    subtotal += line.base;
    gst += line.gst;
  }
  return { subtotal, gst, total: subtotal + gst };
}
