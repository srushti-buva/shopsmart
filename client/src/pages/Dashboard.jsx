import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api, { getErrorMessage } from '../services/api';
import { rupees, formatDate } from '../utils/format';
import '../dashboard.css';

const COLOR = '#0f766e';
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

// "2026-12-12" -> "12 Dec"
const shortDate = (d) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

function StatCard({ label, value, hint, tone }) {
  return (
    <div className={`stat-card ${tone || ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

function SalesTrendChart({ trend }) {
  const total = trend.reduce((sum, d) => sum + d.revenue, 0);
  const bills = trend.reduce((sum, d) => sum + d.bills, 0);

  return (
    <div className="chart-card">
      <h4>Sales</h4>
      <div className="chart-total">
        {rupees.format(total)} <span className="muted">from {bills} bill{bills === 1 ? '' : 's'}</span>
      </div>

      {total === 0 ? (
        <div className="chart-empty">No sales in this period yet.</div>
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={COLOR} stopOpacity={0.3} />
                <stop offset="100%" stopColor={COLOR} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e8ee" />
            <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 12 }} minTickGap={24} />
            <YAxis tickFormatter={(v) => `₹${compact.format(v)}`} tick={{ fontSize: 12 }} width={56} />
            <Tooltip
              formatter={(value) => [rupees.format(value), 'Sales']}
              labelFormatter={(label) => formatDate(label)}
            />
            <Area type="monotone" dataKey="revenue" stroke={COLOR} strokeWidth={2} fill="url(#salesFill)" />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

function TopProductsChart({ products }) {
  return (
    <div className="chart-card">
      <h4>Top selling products</h4>
      <div className="muted small" style={{ marginBottom: 10 }}>
        By quantity sold
      </div>

      {products.length === 0 ? (
        <div className="chart-empty">No sales in this period yet.</div>
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={products} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e3e8ee" />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
            <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12 }} />
            <Tooltip
              formatter={(value, name, item) => [
                `${value} sold · ${rupees.format(item.payload.revenue)}`,
                'Quantity',
              ]}
            />
            <Bar dataKey="qty_sold" fill={COLOR} radius={[0, 4, 4, 0]} barSize={20} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [trend, setTrend] = useState(null);
  const [top, setTop] = useState(null);
  const [days, setDays] = useState(7);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/dashboard/summary')
      .then((res) => setSummary(res.data))
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  // Both charts follow the 7 / 30 day switch
  useEffect(() => {
    Promise.all([
      api.get('/dashboard/sales-trend', { params: { days } }),
      api.get('/dashboard/top-products', { params: { days, limit: 5 } }),
    ])
      .then(([trendRes, topRes]) => {
        setTrend(trendRes.data.trend);
        setTop(topRes.data.products);
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, [days]);

  if (error) return <div className="alert">{error}</div>;
  if (!summary) return <p className="muted">Loading dashboard...</p>;

  return (
    <div>
      <h2 className="page-title">Dashboard</h2>

      <h3 className="section-title">Today</h3>
      <div className="stat-grid">
        <StatCard label="Sales today" value={rupees.format(summary.today.revenue)} />
        <StatCard label="Bills today" value={summary.today.bills} />
      </div>

      <h3 className="section-title">This month</h3>
      <div className="stat-grid">
        <StatCard label="Revenue" value={rupees.format(summary.month.revenue)} />
        <StatCard label="Bills" value={summary.month.bills} />
        <StatCard label="GST collected" value={rupees.format(summary.month.gst)} />
      </div>

      <h3 className="section-title">Stock alerts</h3>
      <div className="stat-grid">
        <StatCard label="Total products" value={summary.stock.total_products} />
        <StatCard
          label="Low stock"
          value={summary.stock.low_stock}
          hint="Need restocking"
          tone={summary.stock.low_stock > 0 ? 'warn' : ''}
        />
        <StatCard
          label="Expiring in 30 days"
          value={summary.stock.expiring_soon}
          tone={summary.stock.expiring_soon > 0 ? 'danger' : ''}
        />
      </div>

      <div className="section-row">
        <h3 className="section-title">Sales analytics</h3>
        <div className="range-toggle">
          <button className={days === 7 ? 'active' : ''} onClick={() => setDays(7)}>
            Last 7 days
          </button>
          <button className={days === 30 ? 'active' : ''} onClick={() => setDays(30)}>
            Last 30 days
          </button>
        </div>
      </div>

      {trend && top ? (
        <div className="chart-grid">
          <SalesTrendChart trend={trend} />
          <TopProductsChart products={top} />
        </div>
      ) : (
        <p className="muted">Loading charts...</p>
      )}
    </div>
  );
}
