import { useState } from 'react';
import Modal from './Modal';
import api, { getErrorMessage } from '../services/api';

export default function StockModal({ product, onClose, onSaved }) {
  const [change, setChange] = useState('');
  const [reason, setReason] = useState('purchase');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const changeNum = Number(change);
  const valid = Number.isInteger(changeNum) && changeNum !== 0;
  const newStock = valid ? product.stock_qty + changeNum : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.post(`/products/${product.id}/stock`, { change_qty: changeNum, reason });
      onSaved('Stock updated');
    } catch (err) {
      setError(getErrorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal title={`Update stock: ${product.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        {error && <div className="alert">{error}</div>}

        <p className="muted">
          Current stock: <strong>{product.stock_qty}</strong>
        </p>

        <label>Quantity to add (use a minus sign to reduce)</label>
        <input
          type="number"
          step="1"
          value={change}
          onChange={(e) => setChange(e.target.value)}
          placeholder="e.g. 20 or -3"
          required
          autoFocus
        />

        <label>Reason</label>
        <select value={reason} onChange={(e) => setReason(e.target.value)}>
          <option value="purchase">Purchase (new stock received)</option>
          <option value="adjustment">Adjustment (damage, count correction)</option>
        </select>

        {valid && (
          <p className={newStock < 0 ? 'text-danger' : 'muted'}>
            New stock will be: <strong>{newStock}</strong>
          </p>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-light" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || !valid || newStock < 0}>
            {saving ? 'Saving...' : 'Update stock'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
