import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import Layout from './components/layout/Layout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import MachinesPage from './pages/MachinesPage';
import MachineDetailPage from './pages/MachineDetailPage';
import AnalyticsPage from './pages/AnalyticsPage';
import AlertsPage from './pages/AlertsPage';
import ProcessesPage from './pages/ProcessesPage';
import SettingsPage from './pages/SettingsPage';
import { getSocket } from './services/socket';
import toast from 'react-hot-toast';

// Protected route wrapper
const ProtectedRoute = ({ children }) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
};

export default function App() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  // Initialize socket and global event listeners after auth
  useEffect(() => {
    if (!isAuthenticated) return;

    const socket = getSocket();

    // Global alert notifications
    socket.on('alert:new', (alert) => {
      const icons = { low: '🔵', medium: '🟡', high: '🟠', critical: '🔴' };
      toast(`${icons[alert.severity] || '⚠️'} ${alert.machineName}: ${alert.message}`, {
        duration: alert.severity === 'critical' ? 8000 : 5000,
        style: {
          background: alert.severity === 'critical' ? 'rgba(220,38,38,0.15)' : undefined,
          borderColor: alert.severity === 'critical' ? 'rgba(220,38,38,0.4)' : undefined,
        },
      });
    });

    socket.on('machine:offline', (data) => {
      toast.error(`Machine offline: ${data.machineName}`, { duration: 6000 });
    });

    return () => {
      socket.off('alert:new');
      socket.off('machine:offline');
    };
  }, [isAuthenticated]);

  return (
    <Routes>
      <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/register" element={isAuthenticated ? <Navigate to="/" replace /> : <RegisterPage />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="machines" element={<MachinesPage />} />
        <Route path="machines/:machineId" element={<MachineDetailPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="alerts" element={<AlertsPage />} />
        <Route path="processes" element={<ProcessesPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
