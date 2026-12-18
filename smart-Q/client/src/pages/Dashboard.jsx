import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Dashboard = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  const destinations = { customer: '/customer/home', staff: '/staff/console', organization_admin: '/admin/overview', super_admin: '/super-admin/overview' };
  return <Navigate to={destinations[user?.role] || '/login'} replace />;
};

export default Dashboard;
