import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../layouts/DashboardLayout';
import CustomerDashboard from './CustomerDashboard';

const CustomerHome = () => {
  const { user } = useAuth();
  return <DashboardLayout><CustomerDashboard user={user} /></DashboardLayout>;
};

export default CustomerHome;
