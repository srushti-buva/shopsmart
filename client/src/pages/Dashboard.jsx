import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

function StatCard({ label, value, hint, tone }) {
  return (
    <div className={`stat-card ${tone || ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/dashboard/summary')
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  if (error) return <div className="alert">{error}</div>;
  if (!data) return <p className="muted">Loading dashboard...</p>;

  return (
    <div>
      <h2 className="page-title">Dashboard</h2>

      <h3 className="section-title">Today</h3>
      <div className="stat-grid">
        <StatCard label="Sales today" value={rupees.format(data.today.revenue)} />
        <StatCard label="Bills today" value={data.today.bills} />
      </div>

      <h3 className="section-title">This month</h3>
      <div className="stat-grid">
        <StatCard label="Revenue" value={rupees.format(data.month.revenue)} />
        <StatCard label="Bills" value={data.month.bills} />
        <StatCard label="GST collected" value={rupees.format(data.month.gst)} />
      </div>

      <h3 className="section-title">Stock alerts</h3>
      <div className="stat-grid">
        <StatCard label="Total products" value={data.stock.total_products} />
        <StatCard
          label="Low stock"
          value={data.stock.low_stock}
          hint="Need restocking"
          tone={data.stock.low_stock > 0 ? 'warn' : ''}
        />
        <StatCard
          label="Expiring in 30 days"
          value={data.stock.expiring_soon}
          tone={data.stock.expiring_soon > 0 ? 'danger' : ''}
        />
      </div>
    </div>
  );
}
