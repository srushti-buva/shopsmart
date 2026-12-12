import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { getErrorMessage } from '../services/api';
import useDebounce from '../hooks/useDebounce';
import { rupees } from '../utils/format';
import { calcLine, calcTotals, fromPaise } from '../utils/billing';
import { downloadInvoice } from '../utils/invoice';
import '../billing.css';

export default function Billing() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search);
  const [results, setResults] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(null); // the bill we just created
  const [pdfError, setPdfError] = useState('');

  const totals = useMemo(() => calcTotals(cart), [cart]);

  const loadProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const params = { limit: 12 };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      const { data } = await api.get('/products', { params });
      setResults(data.products);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoadingProducts(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const addToCart = (product) => {
    setError('');
    setCart((prev) => {
      const existing = prev.find((i) => i.product_id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_qty) return prev; // cannot sell more than we have
        return prev.map((i) => (i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      if (product.stock_qty <= 0) return prev;
      return [
        ...prev,
        {
          product_id: product.id,
          name: product.name,
          price: product.price,
          gst_percent: product.gst_percent,
          stock_qty: product.stock_qty,
          quantity: 1,
        },
      ];
    });
  };

  const setQuantity = (productId, value) => {
    const n = parseInt(value, 10);
    if (Number.isNaN(n)) return;
    setCart((prev) =>
      prev.map((i) =>
        i.product_id === productId ? { ...i, quantity: Math.min(Math.max(n, 1), i.stock_qty) } : i
      )
    );
  };

  const removeItem = (productId) => setCart((prev) => prev.filter((i) => i.product_id !== productId));

  const handleGenerate = async () => {
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        items: cart.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
      };
      if (customerName.trim()) {
        payload.customer = { name: customerName.trim(), phone: customerPhone.trim() || undefined };
      }
      const { data } = await api.post('/bills', payload);

      setDone(data.bill);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      loadProducts(); // stock has changed
    } catch (err) {
      setError(getErrorMessage(err));
      loadProducts(); // refresh stock in case someone else sold items
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async () => {
    setPdfError('');
    try {
      await downloadInvoice(done.id);
    } catch (err) {
      setPdfError(getErrorMessage(err));
    }
  };

  const startNewBill = () => {
    setDone(null);
    setPdfError('');
    setError('');
  };

  return (
    <div>
      <h2 className="page-title">Billing</h2>

      <div className="billing-grid">
        {/* ---------- Left: pick products ---------- */}
        <div className="panel">
          <h3 className="panel-title">Products</h3>
          <div className="toolbar">
            <input
              className="search-input"
              placeholder="Search product to add..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ maxWidth: 'none' }}
            />
          </div>

          <ul className="pick-list">
            {loadingProducts && results.length === 0 && <li className="cart-empty">Loading...</li>}
            {!loadingProducts && results.length === 0 && <li className="cart-empty">No products found</li>}
            {results.map((p) => {
              const out = p.stock_qty <= 0;
              const inCart = cart.find((i) => i.product_id === p.id);
              const maxed = inCart && inCart.quantity >= p.stock_qty;
              return (
                <li className="pick-row" key={p.id}>
                  <div className="pick-info">
                    <div className="pick-name">{p.name}</div>
                    <div className="pick-meta">
                      {rupees.format(Number(p.price))} · GST {Number(p.gst_percent)}% ·{' '}
                      {out ? (
                        <span className="badge badge-danger">Out of stock</span>
                      ) : (
                        <span>Stock: {p.stock_qty}</span>
                      )}
                    </div>
                  </div>
                  <button className="btn btn-light btn-sm" disabled={out || maxed} onClick={() => addToCart(p)}>
                    {maxed ? 'Max' : '+ Add'}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* ---------- Right: cart, or the success panel ---------- */}
        {done ? (
          <div className="panel success-panel">
            <div className="success-icon">✓</div>
            <h3>Bill #{done.id} created</h3>
            <div className="success-total">{rupees.format(done.grand_total)}</div>
            {pdfError && <div className="alert">{pdfError}</div>}
            <div className="success-actions">
              <button className="btn btn-primary" onClick={handleDownload}>
                Download PDF invoice
              </button>
              <button className="btn btn-light" onClick={startNewBill}>
                New bill
              </button>
            </div>
          </div>
        ) : (
          <div className="panel">
            <h3 className="panel-title">Current bill</h3>

            {error && <div className="alert">{error}</div>}

            {cart.length === 0 ? (
              <div className="cart-empty">Cart is empty. Add products from the list.</div>
            ) : (
              <div>
                {cart.map((item) => {
                  const line = calcLine(item);
                  return (
                    <div className="cart-row" key={item.product_id}>
                      <div>
                        <div className="cart-name">{item.name}</div>
                        <div className="muted small">
                          {rupees.format(Number(item.price))} · GST {Number(item.gst_percent)}%
                        </div>
                      </div>
                      <div className="qty-control">
                        <button
                          onClick={() => setQuantity(item.product_id, item.quantity - 1)}
                          disabled={item.quantity <= 1}
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min="1"
                          max={item.stock_qty}
                          value={item.quantity}
                          onChange={(e) => setQuantity(item.product_id, e.target.value)}
                        />
                        <button
                          onClick={() => setQuantity(item.product_id, item.quantity + 1)}
                          disabled={item.quantity >= item.stock_qty}
                        >
                          +
                        </button>
                      </div>
                      <div className="line-total">{rupees.format(fromPaise(line.total))}</div>
                      <button className="remove-btn" onClick={() => removeItem(item.product_id)} aria-label="Remove">
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="customer-fields">
              <div>
                <label>Customer name (optional)</label>
                <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
              </div>
              <div>
                <label>Phone (optional)</label>
                <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
              </div>
            </div>
            {customerPhone.trim() && !customerName.trim() && (
              <p className="muted small">Enter the customer name too, otherwise the phone number is not saved.</p>
            )}

            <div className="totals">
              <div className="totals-row">
                <span>Subtotal</span>
                <span>{rupees.format(fromPaise(totals.subtotal))}</span>
              </div>
              <div className="totals-row">
                <span>GST</span>
                <span>{rupees.format(fromPaise(totals.gst))}</span>
              </div>
              <div className="totals-row grand">
                <span>Total</span>
                <span>{rupees.format(fromPaise(totals.total))}</span>
              </div>
            </div>

            <button
              className="btn btn-primary generate-btn"
              disabled={cart.length === 0 || submitting}
              onClick={handleGenerate}
            >
              {submitting ? 'Creating bill...' : 'Generate bill'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
