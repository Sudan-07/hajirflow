import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';

import Login from './pages/Login';
import AdminDashboard from './pages/admin/AdminDashboard';
import Departments from './pages/admin/Departments';
import StaffManagement from './pages/admin/StaffManagement';
import AttendanceMonitor from './pages/admin/AttendanceMonitor';
import LeaveApprovals from './pages/admin/LeaveApprovals';
import PayrollManagement from './pages/admin/PayrollManagement';
import OfficeSettings from './pages/admin/OfficeSettings';

import StaffDashboard from './pages/staff/StaffDashboard';
import MyAttendance from './pages/staff/MyAttendance';
import MyLeaves from './pages/staff/MyLeaves';
import MyPayslips from './pages/staff/MyPayslips';
import Profile from './pages/Profile';

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'admin' ? '/admin' : '/staff'} replace />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/" element={<HomeRedirect />} />

            {/* Admin Portal */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<AdminDashboard />} />
              <Route path="departments" element={<Departments />} />
              <Route path="staff" element={<StaffManagement />} />
              <Route path="attendance" element={<AttendanceMonitor />} />
              <Route path="my-attendance" element={<MyAttendance showCheckIn />} />
              <Route path="leaves" element={<LeaveApprovals />} />
              <Route path="payroll" element={<PayrollManagement />} />
              <Route path="settings" element={<OfficeSettings />} />
              <Route path="profile" element={<Profile />} />
            </Route>

            {/* Staff Portal */}
            <Route
              path="/staff"
              element={
                <ProtectedRoute allowedRoles={['staff', 'admin']}>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<StaffDashboard />} />
              <Route path="attendance" element={<MyAttendance />} />
              <Route path="leaves" element={<MyLeaves />} />
              <Route path="payslips" element={<MyPayslips />} />
              <Route path="profile" element={<Profile />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
