import { useState } from 'react';
import { NavLink, useNavigate, useLocation, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Users,
  Clock,
  CalendarDays,
  Wallet,
  MapPin,
  LogOut,
  Menu,
  X,
  FileSpreadsheet,
  UserCog,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/formatters';
import StatusBadge from './StatusBadge';

const ADMIN_NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/departments', label: 'Departments', icon: Building2 },
  { to: '/admin/staff', label: 'Staff Management', icon: Users },
  { to: '/admin/attendance', label: 'Attendance Monitor', icon: Clock },
  { to: '/admin/my-attendance', label: 'My Attendance', icon: UserCheck },
  { to: '/admin/leaves', label: 'Leave Approvals', icon: CalendarDays },
  { to: '/admin/payroll', label: 'Payroll Management', icon: Wallet },
  { to: '/admin/settings', label: 'Office Settings', icon: MapPin },
  { to: '/admin/profile', label: 'Profile & Password', icon: UserCog },
];

const STAFF_NAV = [
  { to: '/staff', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/staff/attendance', label: 'My Attendance', icon: Clock },
  { to: '/staff/leaves', label: 'My Leaves', icon: CalendarDays },
  { to: '/staff/payslips', label: 'My Payslips', icon: FileSpreadsheet },
  { to: '/staff/profile', label: 'Profile & Password', icon: UserCog },
];

const PAGE_TITLES = {
  '/admin': 'Admin Dashboard',
  '/admin/departments': 'Departments',
  '/admin/staff': 'Staff Management',
  '/admin/attendance': 'Attendance Monitor',
  '/admin/my-attendance': 'My Attendance',
  '/admin/leaves': 'Leave Approvals',
  '/admin/payroll': 'Payroll Management',
  '/admin/settings': 'Office Settings',
  '/admin/profile': 'Profile & Password',
  '/staff': 'Staff Dashboard',
  '/staff/attendance': 'My Attendance',
  '/staff/leaves': 'My Leaves',
  '/staff/payslips': 'My Payslips',
  '/staff/profile': 'Profile & Password',
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAdmin = user?.role === 'admin';
  const navItems = isAdmin ? ADMIN_NAV : STAFF_NAV;
  const currentTitle = PAGE_TITLES[location.pathname] || 'HajirFlow';
  const profilePath = isAdmin ? '/admin/profile' : '/staff/profile';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 overflow-x-clip">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Desktop Collapsible Sidebar (w-64 <-> w-16) + Mobile Slide-Over Drawer */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 h-screen w-64 bg-white border-r border-slate-200 text-slate-700 flex flex-col transition-all duration-200 ease-in-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:shrink-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${desktopOpen ? 'lg:w-64' : 'lg:w-16'}`}
      >
        {/* Sidebar Header */}
        <div
          className={`h-16 flex items-center border-b border-slate-200 shrink-0 ${
            desktopOpen ? 'justify-between px-4' : 'justify-between px-4 lg:justify-center lg:px-0'
          }`}
        >
          <div className={`flex items-center gap-3 min-w-0 ${desktopOpen ? '' : 'lg:hidden'}`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white font-bold text-sm">
              HF
            </div>
            <div className="truncate">
              <p className="text-base font-bold text-slate-900 leading-tight">HajirFlow</p>
              <p className="text-xs text-slate-500">
                {isAdmin ? 'Admin HR Portal' : 'Staff Portal'}
              </p>
            </div>
          </div>

          {/* Desktop Hamburger Toggle inside Sidebar Header */}
          <button
            type="button"
            onClick={() => setDesktopOpen((prev) => !prev)}
            className="hidden lg:inline-flex items-center justify-center p-2 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="Toggle sidebar"
            title={desktopOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Mobile Close Button inside Drawer Header */}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100 transition-colors"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className={`flex-1 min-h-0 overflow-y-auto py-4 space-y-1 ${desktopOpen ? 'px-3' : 'px-3 lg:px-2'}`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={item.label}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    desktopOpen ? '' : 'lg:justify-center lg:px-0'
                  } ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className={`truncate ${desktopOpen ? '' : 'lg:hidden'}`}>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Clickable User Card & Sign Out */}
        <div className={`border-t border-slate-200 space-y-3 shrink-0 ${desktopOpen ? 'p-4' : 'p-4 lg:p-2'}`}>
          <NavLink
            to={profilePath}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5 hover:bg-slate-100 transition-colors ${
              desktopOpen ? '' : 'lg:justify-center lg:p-2'
            }`}
            title="Profile & Change Password"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700 font-bold text-xs">
              {getInitials(user?.full_name)}
            </div>
            <div className={`min-w-0 flex-1 ${desktopOpen ? '' : 'lg:hidden'}`}>
              <p className="truncate text-sm font-semibold text-slate-900">{user?.full_name}</p>
              <p className="truncate text-xs text-slate-500">{user?.emp_code}</p>
            </div>
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign Out"
            className={`flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-300 transition-colors ${
              desktopOpen ? '' : 'lg:px-0'
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span className={desktopOpen ? '' : 'lg:hidden'}>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 w-full flex flex-col min-w-0">
        {/* Clean Light Topbar (desktop has NO hamburger button) */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h2 className="text-base font-semibold text-slate-900 truncate">{currentTitle}</h2>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline-block text-xs font-medium text-slate-500">
              {new Date().toLocaleDateString('en-US', {
                weekday: 'short',
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </span>
            <NavLink
              to={profilePath}
              className="hidden sm:inline-block text-sm font-medium text-slate-700 hover:text-blue-600 transition-colors"
            >
              {user?.full_name}
            </NavLink>
            <StatusBadge value={user?.role} />
          </div>
        </header>

        <main className="flex-1 w-full p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
