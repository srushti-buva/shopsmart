import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';
import Modal from '../components/Modal';
import { rupees, formatDateTime } from '../utils/format';
import { downloadInvoice } from '../utils/invoice';
import '../billing.css';

export default function Bills() {
  const [bills, setBills] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState('');

  const loadBills = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (from) params.from = from;
      if (to) params.to = to;
      const { data } = await api.get('/bills', { params });
      setBills(data.bills);
      setPagination(data.pagination);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, from, to]);

  useEffect(() => {
    loadBills();
  }, [loadBills]);

  const openDetail = async (id) => {
    setDetailError('');
    try {
      const { data } = await api.get(`/bills/${id}`);
      setDetail(data.bill);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handlePdf = async (id, setErr) => {
    try {
      await downloadInvoice(id);
    } catch (err) {
      setErr(getErrorMessage(err));
    }
  };

  return (
    <div>
      <h2 className="page-title">Bills</h2>

      {error && <div className="alert">{error}</div>}

      <div className="date-filters">
        <div>
          <label>From</label>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div>
          <label>To</label>
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </div>
        {(from || to) && (
          <button
            className="btn btn-light"
            onClick={() => {
              setFrom('');
              setTo('');
              setPage(1);
            }}
          >
            Clear
          </button>
        )}
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Bill</th>
              <th>Date</th>
              <th>Customer</th>
              <th>Billed by</th>
              <th className="num">Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loading && bills.length === 0 && (
              <tr>
                <td colSpan={6} className="muted center">
                  Loading...
                </td>
              </tr>
            )}
            {!loading && bills.length === 0 && (
              <tr>
                <td colSpan={6} className="muted center">
                  No bills found
                </td>
              </tr>
            )}
            {bills.map((b) => (
              <tr key={b.id}>
                <td className="cell-title">#{b.id}</td>
                <td>{formatDateTime(b.created_at)}</td>
                <td>{b.customer_name || <span className="muted">Walk-in</span>}</td>
                <td>{b.created_by_name}</td>
                <td className="num">{rupees.format(Number(b.grand_total))}</td>
                <td className="row-actions">
                  <button className="btn btn-light btn-sm" onClick={() => openDetail(b.id)}>
                    View
                  </button>
                  <button className="btn btn-light btn-sm" onClick={() => handlePdf(b.id, setError)}>
                    PDF
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pagination">
        <span className="muted">
          {pagination.total} bill{pagination.total === 1 ? '' : 's'} · Page {pagination.page} of{' '}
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

      {detail && (
        <Modal title={`Bill #${detail.id}`} onClose={() => setDetail(null)}>
          {detailError && <div className="alert">{detailError}</div>}

          <div className="detail-meta">
            <div>
              <div>{detail.customer_name || 'Walk-in customer'}</div>
              {detail.customer_phone && <div className="muted">{detail.customer_phone}</div>}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div>{formatDateTime(detail.created_at)}</div>
              <div className="muted">Billed by {detail.created_by_name}</div>
            </div>
          </div>

          <table className="detail-table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="num">Qty</th>
                <th className="num">Rate</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {detail.items.map((it) => (
                <tr key={it.product_id}>
                  <td>{it.product_name}</td>
                  <td className="num">{it.quantity}</td>
                  <td className="num">{rupees.format(Number(it.unit_price))}</td>
                  <td className="num">{rupees.format(Number(it.line_total))}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="totals">
            <div className="totals-row">
              <span>Subtotal</span>
              <span>{rupees.format(Number(detail.subtotal))}</span>
            </div>
            <div className="totals-row">
              <span>GST</span>
              <span>{rupees.format(Number(detail.gst_total))}</span>
            </div>
            <div className="totals-row grand">
              <span>Total</span>
              <span>{rupees.format(Number(detail.grand_total))}</span>
            </div>
          </div>

          <div className="modal-actions">
            <button className="btn btn-light" onClick={() => setDetail(null)}>
              Close
            </button>
            <button className="btn btn-primary" onClick={() => handlePdf(detail.id, setDetailError)}>
              Download PDF
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
