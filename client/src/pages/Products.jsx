import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import useDebounce from '../hooks/useDebounce';
import { rupees, formatDate, daysUntil } from '../utils/format';
import Modal from '../components/Modal';
import ProductFormModal from '../components/ProductFormModal';
import StockModal from '../components/StockModal';
import CategoriesModal from '../components/CategoriesModal';

function ExpiryCell({ date }) {
  if (!date) return <span className="muted">—</span>;
  const days = daysUntil(date);
  return (
    <span>
      {formatDate(date)}{' '}
      {days < 0 && <span className="badge badge-danger">Expired</span>}
      {days >= 0 && days <= 30 && <span className="badge badge-warn">{days}d left</span>}
    </span>
  );
}

export default function Products() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [page, setPage] = useState(1);

  // modal = { type: 'add' | 'edit' | 'stock' | 'delete' | 'categories', product? }
  const [modal, setModal] = useState(null);
  const [deleteError, setDeleteError] = useState('');

  const debouncedSearch = useDebounce(search);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (category) params.category = category;
      if (lowOnly) params.lowStock = 'true';

      const { data } = await api.get('/products', { params });

      // Deleted the last item on the last page? Go back one page.
      if (data.products.length === 0 && page > 1) {
        setPage(page - 1);
        return;
      }
      setProducts(data.products);
      setPagination(data.pagination);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, category, lowOnly]);

  const loadCategories = useCallback(async () => {
    try {
      const { data } = await api.get('/categories');
      setCategories(data.categories);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const showNotice = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(''), 3000);
  };

  const handleSaved = (message) => {
    setModal(null);
    showNotice(message);
    loadProducts();
    loadCategories();
  };

  const handleDelete = async () => {
    setDeleteError('');
    try {
      await api.delete(`/products/${modal.product.id}`);
      setModal(null);
      showNotice('Product deleted');
      loadProducts();
      loadCategories();
    } catch (err) {
      setDeleteError(getErrorMessage(err));
    }
  };

  const closeModal = () => {
    setModal(null);
    setDeleteError('');
  };

  return (
    <div>
      <div className="page-header">
        <h2 className="page-title">Products</h2>
        {isAdmin && (
          <div className="header-actions">
            <button className="btn btn-light" onClick={() => setModal({ type: 'categories' })}>
              Categories
            </button>
            <button className="btn btn-primary" onClick={() => setModal({ type: 'add' })}>
              + Add product
            </button>
          </div>
        )}
      </div>

      {notice && <div className="notice">{notice}</div>}
      {error && <div className="alert">{error}</div>}

      <div className="toolbar">
        <input
          className="search-input"
          placeholder="Search products..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <label className="check">
          <input
            type="checkbox"
            checked={lowOnly}
            onChange={(e) => {
              setLowOnly(e.target.checked);
              setPage(1);
            }}
          />
          Low stock only
        </label>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Product</th>
              <th className="num">Price</th>
              <th className="num">GST</th>
              <th className="num">Stock</th>
              <th>Expiry</th>
              {isAdmin && <th></th>}
            </tr>
          </thead>
          <tbody>
            {loading && products.length === 0 && (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="muted center">
                  Loading...
                </td>
              </tr>
            )}
            {!loading && products.length === 0 && (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="muted center">
                  No products found
                </td>
              </tr>
            )}
            {products.map((p) => {
              const isLow = p.stock_qty <= p.low_stock_limit;
              return (
                <tr key={p.id}>
                  <td>
                    <div className="cell-title">{p.name}</div>
                    <div className="muted small">{p.category_name || 'No category'}</div>
                  </td>
                  <td className="num">{rupees.format(Number(p.price))}</td>
                  <td className="num">{Number(p.gst_percent)}%</td>
                  <td className="num">
                    {p.stock_qty} {isLow && <span className="badge badge-warn">Low</span>}
                  </td>
                  <td>
                    <ExpiryCell date={p.expiry_date} />
                  </td>
                  {isAdmin && (
                    <td className="row-actions">
                      <button className="btn btn-light btn-sm" onClick={() => setModal({ type: 'stock', product: p })}>
                        Stock
                      </button>
                      <button className="btn btn-light btn-sm" onClick={() => setModal({ type: 'edit', product: p })}>
                        Edit
                      </button>
                      <button
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => setModal({ type: 'delete', product: p })}
                      >
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="pagination">
        <span className="muted">
          {pagination.total} product{pagination.total === 1 ? '' : 's'} · Page {pagination.page} of{' '}
          {Math.max(pagination.totalPages, 1)}
        </span>
        <div>
          <button className="btn btn-light btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>{' '}
          <button
            className="btn btn-light btn-sm"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      </div>

      {(modal?.type === 'add' || modal?.type === 'edit') && (
        <ProductFormModal
          product={modal.product}
          categories={categories}
          onClose={closeModal}
          onSaved={handleSaved}
        />
      )}

      {modal?.type === 'stock' && (
        <StockModal product={modal.product} onClose={closeModal} onSaved={handleSaved} />
      )}

      {modal?.type === 'categories' && (
        <CategoriesModal
          categories={categories}
          onClose={closeModal}
          onChanged={() => {
            loadCategories();
            loadProducts();
          }}
        />
      )}

      {modal?.type === 'delete' && (
        <Modal title="Delete product" onClose={closeModal}>
          {deleteError && <div className="alert">{deleteError}</div>}
          <p>
            Delete <strong>{modal.product.name}</strong>? This cannot be undone.
          </p>
          <div className="modal-actions">
            <button className="btn btn-light" onClick={closeModal}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete}>
              Delete
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
