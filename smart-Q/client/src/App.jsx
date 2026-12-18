import React, { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Landing from './pages/Landing';
import { Toaster } from 'react-hot-toast';
import { useAuth } from './context/AuthContext';

const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Profile = lazy(() => import('./pages/Profile'));
const NotFound = lazy(() => import('./pages/NotFound'));
const BrowseOrganizations = lazy(() => import('./pages/BrowseOrganizations'));
const OrganizationDetail = lazy(() => import('./pages/OrganizationDetail'));
const CustomerHome = lazy(() => import('./pages/CustomerHome'));
const CustomerToken = lazy(() => import('./pages/CustomerToken'));
const StaffConsole = lazy(() => import('./pages/StaffConsole'));
const OrganizationAdmin = lazy(() => import('./pages/OrganizationAdmin'));
const SuperAdmin = lazy(() => import('./pages/SuperAdmin'));
const StaffScanner = lazy(() => import('./pages/StaffScanner'));
const Analytics = lazy(() => import('./pages/Analytics'));
const LoadingPage = () => <div className="min-h-40 animate-pulse rounded-2xl bg-slate-900 p-6 text-sm text-slate-400">Loading SmartQ tools…</div>;

const DashboardRedirect = () => {
  const { user } = useAuth();
  const destinations = {
    customer: '/customer/home',
    staff: '/staff/console',
    organization_admin: '/admin/overview',
    super_admin: '/super-admin/overview'
  };
  return <Navigate to={destinations[user?.role] || '/login'} replace />;
};

const RouteTitle = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const titles = [
      [/^\/$/, 'SmartQ | Digital Queue & Appointments'],
      [/^\/organizations\/?$/, 'Browse organizations | SmartQ'],
      [/^\/organizations\/[^/]+$/, 'Organization services | SmartQ'],
      [/\/customer\/token\//, 'My queue token | SmartQ'],
      [/^\/customer\/appointments/, 'My appointments | SmartQ'],
      [/^\/customer\/home/, 'My SmartQ | Digital queues'],
      [/^\/staff\/console/, 'Counter console | SmartQ'],
      [/\/staff\/scanner/, 'QR check-in | SmartQ'],
      [/\/analytics/, 'Analytics | SmartQ'],
      [/\/admin/, 'Organization admin | SmartQ'],
      [/\/super-admin/, 'Platform admin | SmartQ'],
      [/\/profile/, 'My profile | SmartQ'],
      [/\/register/, 'Create account | SmartQ'],
      [/\/login/, 'Sign in | SmartQ']
    ];
    document.title = titles.find(([pattern]) => pattern.test(pathname))?.[1] || 'SmartQ | Digital Queue & Appointments';
  }, [pathname]);

  return null;
};

const PageTransition = ({ children }) => {
  const { pathname } = useLocation();
  return <div key={pathname} className="route-transition">{children}</div>;
};

function App() {
  return (
    <Router>
      <AuthProvider>
        <RouteTitle />
        <Toaster position="top-right" toastOptions={{ duration: 3500 }} />
        <PageTransition>
          <Suspense fallback={<LoadingPage />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/organizations" element={<BrowseOrganizations />} />
              <Route path="/organizations/:id" element={<OrganizationDetail />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route
                path="/dashboard"
                element={<ProtectedRoute><DashboardRedirect /></ProtectedRoute>}
              />
              <Route path="/customer/home" element={<ProtectedRoute allowedRoles={['customer']}><CustomerHome /></ProtectedRoute>} />
              <Route path="/customer/appointments" element={<ProtectedRoute allowedRoles={['customer']}><CustomerHome /></ProtectedRoute>} />
              <Route path="/customer/token/:id" element={<ProtectedRoute allowedRoles={['customer']}><CustomerToken /></ProtectedRoute>} />
              <Route path="/staff/console" element={<ProtectedRoute allowedRoles={['staff', 'organization_admin', 'super_admin']}><StaffConsole /></ProtectedRoute>} />
              <Route path="/staff/scanner" element={<ProtectedRoute allowedRoles={['staff', 'organization_admin', 'super_admin']}><StaffScanner /></ProtectedRoute>} />
              <Route path="/admin/overview" element={<ProtectedRoute allowedRoles={['organization_admin']}><OrganizationAdmin /></ProtectedRoute>} />
              <Route path="/admin/staff" element={<ProtectedRoute allowedRoles={['organization_admin']}><OrganizationAdmin /></ProtectedRoute>} />
              <Route path="/admin/analytics" element={<ProtectedRoute allowedRoles={['organization_admin']}><Analytics /></ProtectedRoute>} />
              <Route path="/super-admin/overview" element={<ProtectedRoute allowedRoles={['super_admin']}><SuperAdmin /></ProtectedRoute>} />
              <Route path="/super-admin/analytics" element={<ProtectedRoute allowedRoles={['super_admin']}><Analytics scope="super-admin" /></ProtectedRoute>} />
              <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </PageTransition>
      </AuthProvider>
    </Router>
  );
}

export default App;
