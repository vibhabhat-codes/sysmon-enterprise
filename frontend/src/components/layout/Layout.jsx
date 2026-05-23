import React, { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Server, BarChart3, Bell, Cpu, Settings,
  LogOut, Menu, X, Zap, ChevronRight, Activity,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { disconnectSocket } from '../../services/socket';
import { useQuery } from '@tanstack/react-query';
import { alertsAPI } from '../../services/api';
import clsx from 'clsx';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/machines', icon: Server, label: 'Machines' },
  { to: '/analytics', icon: BarChart3, label: 'Analytics' },
  { to: '/alerts', icon: Bell, label: 'Alerts' },
  { to: '/processes', icon: Cpu, label: 'Processes' },
  { to: '/settings', icon: Settings, label: 'Settings' },
];

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const { data: alertSummary } = useQuery({
    queryKey: ['alert-summary'],
    queryFn: () => alertsAPI.summary().then((r) => r.data.summary),
    refetchInterval: 30000,
  });

  const handleLogout = () => {
    disconnectSocket();
    logout();
    navigate('/login');
  };

  const Sidebar = () => (
    <aside className="flex h-full w-60 flex-col border-r bg-base-900/80 backdrop-blur-md"
      style={{ borderColor: 'var(--border-subtle)' }}>
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-500/20 ring-1 ring-accent-500/40">
          <Activity className="h-4 w-4 text-accent-400" />
        </div>
        <div>
          <span className="font-display text-base font-bold text-white">SysMon</span>
          <span className="ml-1.5 rounded-full bg-accent-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent-400">
            Enterprise
          </span>
        </div>
      </div>

      {/* Nav links */}
      <nav className="flex-1 space-y-0.5 px-3 py-2">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => clsx('nav-link', isActive && 'active')}
            onClick={() => setSidebarOpen(false)}
          >
            <Icon className="h-4 w-4 flex-shrink-0" />
            <span className="flex-1">{label}</span>
            {label === 'Alerts' && alertSummary?.total > 0 && (
              <span className="ml-auto rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {alertSummary.total}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Status bar */}
      <div className="mx-3 mb-3 rounded-lg p-3" style={{ background: 'rgba(99,102,241,0.06)', border: '1px solid var(--border-subtle)' }}>
        <div className="flex items-center gap-2">
          <span className="pulse-dot relative inline-flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          <span className="text-xs text-slate-400">Live monitoring active</span>
        </div>
      </div>

      {/* User */}
      <div className="border-t px-3 py-4" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-500/20 text-sm font-bold text-accent-400">
            {user?.name?.[0]?.toUpperCase() || 'U'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-200">{user?.name}</p>
            <p className="truncate text-xs text-slate-500">{user?.role}</p>
          </div>
          <button onClick={handleLogout} className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white/5 hover:text-slate-300"
            title="Logout">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-grid" style={{ backgroundColor: 'var(--bg-base)' }}>
      {/* Desktop sidebar */}
      <div className="hidden lg:flex">
        <Sidebar />
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <div className="relative z-10 flex w-60">
            <Sidebar />
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Mobile top bar */}
        <header className="flex items-center gap-3 border-b px-4 py-3 lg:hidden"
          style={{ borderColor: 'var(--border-subtle)', background: 'rgba(6,13,31,0.9)' }}>
          <button onClick={() => setSidebarOpen(true)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5">
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-display text-sm font-bold text-white">SysMon</span>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6 animate-fade-in">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
