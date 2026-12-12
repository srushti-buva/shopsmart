import { useState } from 'react';
import Modal from './Modal';
import api, { getErrorMessage } from '../services/api';

export default function CategoriesModal({ categories, onClose, onChanged }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError('');
    setBusy(true);
    try {
      await api.post('/categories', { name: name.trim() });
      setName('');
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (category) => {
    const warning = category.product_count
      ? `Delete "${category.name}"? Its ${category.product_count} product(s) will have no category.`
      : `Delete "${category.name}"?`;
    if (!window.confirm(warning)) return;

    setError('');
    try {
      await api.delete(`/categories/${category.id}`);
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <Modal title="Categories" onClose={onClose}>
      {error && <div className="alert">{error}</div>}

      <form className="inline-form" onSubmit={handleAdd}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name" />
        <button className="btn btn-primary" type="submit" disabled={busy}>
          Add
        </button>
      </form>

      <ul className="simple-list">
        {categories.length === 0 && <li className="muted">No categories yet</li>}
        {categories.map((c) => (
          <li key={c.id}>
            <span>
              {c.name} <span className="muted">({c.product_count} products)</span>
            </span>
            <button className="btn btn-danger-outline btn-sm" onClick={() => handleDelete(c)}>
              Delete
            </button>
          </li>
        ))}
      </ul>

      <div className="modal-actions">
        <button className="btn btn-light" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}
