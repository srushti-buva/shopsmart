import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import ComingSoon from './pages/ComingSoon';
import { useAuth } from './context/AuthContext';

// "/" sends admin to the dashboard and staff straight to billing
function RoleRedirect() {
  const { user } = useAuth();
  return <Navigate to={user.role === 'admin' ? '/dashboard' : '/billing'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<RoleRedirect />} />

          <Route element={<ProtectedRoute roles={['admin']} />}>
            <Route path="dashboard" element={<Dashboard />} />
          </Route>

          <Route path="billing" element={<ComingSoon title="Billing" />} />
          <Route path="products" element={<Products />} />
          <Route path="bills" element={<ComingSoon title="Bills" />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
