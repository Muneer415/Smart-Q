import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, User, Users, BarChart3, ScanLine, Building2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Sidebar = ({ isOpen }) => {
  const { user } = useAuth();

  const roleLinks = {
    customer: [{ name: 'Home', path: '/customer/home', icon: LayoutDashboard }, { name: 'Browse', path: '/organizations', icon: Building2 }],
    staff: [{ name: 'Counter console', path: '/staff/console', icon: LayoutDashboard }, { name: 'QR scanner', path: '/staff/scanner', icon: ScanLine }],
    organization_admin: [{ name: 'Overview', path: '/admin/overview', icon: LayoutDashboard }, { name: 'Analytics', path: '/admin/analytics', icon: BarChart3 }, { name: 'Staff', path: '/admin/staff', icon: Users }],
    super_admin: [{ name: 'Platform overview', path: '/super-admin/overview', icon: LayoutDashboard }, { name: 'Analytics', path: '/super-admin/analytics', icon: BarChart3 }],
  };
  const links = [...(roleLinks[user?.role] || []), { name: 'Profile', path: '/profile', icon: User }];

  return (
    <aside
      className={`fixed left-0 top-[73px] z-30 h-[calc(100vh-73px)] w-64 shrink-0 glass border-r border-slate-800 transition-transform duration-300 md:sticky md:top-[73px] md:h-[calc(100dvh-73px)] md:self-start md:translate-x-0 ${isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
    >
      <div className="p-6 flex flex-col h-full justify-between">
        <div className="space-y-6">
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase tracking-widest px-3 block mb-4">
              Menu
            </span>
            <nav className="space-y-1">
              {links.map((link) => {
                const Icon = link.icon;
                return (
                  <NavLink
                    key={link.path}
                    to={link.path}
                    className={({ isActive }) =>
                      `flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${isActive
                        ? 'bg-indigo-600/10 text-indigo-400 border border-indigo-500/20'
                        : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                      }`
                    }
                  >
                    <Icon size={18} />
                    <span>{link.name}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {user && (
            <div>
              <span className="text-xs font-bold text-slate-500 uppercase tracking-widest px-3 block mb-4">
                User Details
              </span>
              <div className="px-3 space-y-2">

                <p className="text-xs text-slate-400 truncate">{user.email}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
