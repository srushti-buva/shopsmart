import { useState } from 'react';
import Modal from './Modal';
import api, { getErrorMessage } from '../services/api';

// Used for both "Add product" (no product prop) and "Edit product".
// Stock is only set when adding; later changes go through the "Stock" button so they are logged.
export default function ProductFormModal({ product, categories, onClose, onSaved }) {
  const isEdit = Boolean(product);

  const [form, setForm] = useState({
    name: product?.name ?? '',
    category_id: product?.category_id ?? '',
    price: product?.price ?? '',
    gst_percent: product?.gst_percent ?? 0,
    stock_qty: 0,
    low_stock_limit: product?.low_stock_limit ?? 10,
    expiry_date: product?.expiry_date ? String(product.expiry_date).slice(0, 10) : '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);

    const payload = {
      name: form.name.trim(),
      category_id: form.category_id || null,
      price: Number(form.price),
      gst_percent: Number(form.gst_percent),
      low_stock_limit: Number(form.low_stock_limit),
      expiry_date: form.expiry_date || null,
    };
    if (!isEdit) payload.stock_qty = Number(form.stock_qty);

    try {
      if (isEdit) {
        await api.put(`/products/${product.id}`, payload);
      } else {
        await api.post('/products', payload);
      }
      onSaved(isEdit ? 'Product updated' : 'Product added');
    } catch (err) {
      setError(getErrorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal title={isEdit ? 'Edit product' : 'Add product'} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        {error && <div className="alert">{error}</div>}

        <div className="form-grid">
          <div className="full">
            <label>Product name</label>
            <input value={form.name} onChange={set('name')} required autoFocus />
          </div>

          <div>
            <label>Category</label>
            <select value={form.category_id} onChange={set('category_id')}>
              <option value="">No category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label>Price (₹)</label>
            <input type="number" min="0" step="0.01" value={form.price} onChange={set('price')} required />
          </div>

          <div>
            <label>GST %</label>
            <input type="number" min="0" max="100" step="0.01" value={form.gst_percent} onChange={set('gst_percent')} />
          </div>

          {!isEdit && (
            <div>
              <label>Opening stock</label>
              <input type="number" min="0" step="1" value={form.stock_qty} onChange={set('stock_qty')} />
            </div>
          )}

          <div>
            <label>Low stock alert at</label>
            <input type="number" min="0" step="1" value={form.low_stock_limit} onChange={set('low_stock_limit')} />
          </div>

          <div>
            <label>Expiry date (optional)</label>
            <input type="date" value={form.expiry_date} onChange={set('expiry_date')} />
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-light" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : isEdit ? 'Save changes' : 'Add product'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
