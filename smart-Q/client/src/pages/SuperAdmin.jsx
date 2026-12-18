import DashboardLayout from '../layouts/DashboardLayout';
import AdminDashboard from './AdminDashboard';

const SuperAdmin = () => <DashboardLayout><AdminDashboard role="super_admin" /></DashboardLayout>;

export default SuperAdmin;
