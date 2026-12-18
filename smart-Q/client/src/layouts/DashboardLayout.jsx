import React, { useState } from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { NavLink } from 'react-router-dom';
import { CalendarDays, Home, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DashboardLayout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user } = useAuth();

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-900 text-slate-100">
      {/* Top Navigation */}
      <Navbar onToggleSidebar={toggleSidebar} />

      <div className="flex flex-1 relative">
        {/* Left Drawer / Navigation */}
        <Sidebar isOpen={sidebarOpen} />

        {/* Backdrop for mobile sidebar */}
        {sidebarOpen && (
          <div
            onClick={toggleSidebar}
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-20 md:hidden"
          ></div>
        )}

        {/* Content Pane */}
        <main className="min-w-0 flex-1 p-4 pb-24 md:p-8 md:pb-8 overflow-y-auto max-w-7xl mx-auto w-full">
          {children}
        </main>
      </div>
      {user?.role === 'customer' && (
        <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-slate-800 bg-slate-950/95 px-2 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur md:hidden" aria-label="Customer navigation">
          {[['Home', '/customer/home', Home], ['Browse', '/organizations', Search], ['Appointments', '/customer/appointments', CalendarDays]].map(([label, path, Icon]) => (
            <NavLink key={path} to={path} className={({ isActive }) => `flex flex-col items-center gap-1 py-1 text-xs ${isActive ? 'text-indigo-400' : 'text-slate-400'}`}>
              <Icon size={19} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
};

export default DashboardLayout;
