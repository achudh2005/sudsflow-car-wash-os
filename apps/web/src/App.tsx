import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from './stores/useAuthStore';
import { useThemeStore } from './stores/useThemeStore';
import { LaunchWashLoader, WaterLevelRouteBar, WheelDropletsLoader } from './components/carwash/WashLoaders';
import { ToastViewport } from './components/carwash/ui';
import { CommandPalette } from './components/layout/CommandPalette';
import { AppShell } from './components/layout/AppShell';
import { HomePage } from './pages/public/HomePage';
import { AboutPage } from './pages/public/AboutPage';
import { DesignSystemPage } from './pages/DesignSystemPage';
import { LoginPage } from './pages/auth/LoginPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { OwnerDashboardPage } from './pages/owner/OwnerDashboardPage';
import { OwnerEmployeesPage } from './pages/owner/OwnerEmployeesPage';
import { OwnerSettingsPage } from './pages/owner/OwnerSettingsPage';
import { OwnerAuditPage } from './pages/owner/OwnerAuditPage';
import { StaffDashboardPage } from './pages/staff/StaffDashboardPage';
import { StaffProfilePage } from './pages/staff/StaffProfilePage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function RequireAuth({
  children,
  allowedRoles,
}: {
  children: ReactNode;
  allowedRoles?: Array<'owner' | 'manager' | 'staff'>;
}) {
  const { user, initialized } = useAuthStore();

  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <WheelDropletsLoader label="Restoring studio session..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.roleSlug)) {
    return <Navigate to={user.roleSlug === 'staff' ? '/staff' : '/owner'} replace />;
  }

  return <AppShell>{children}</AppShell>;
}

function RouteBarObserver() {
  const location = useLocation();
  return <WaterLevelRouteBar active={false} key={location.pathname} />;
}

export function App() {
  const refreshSession = useAuthStore((s) => s.refreshSession);
  const applyToDom = useThemeStore((s) => s.applyToDom);

  useEffect(() => {
    applyToDom();
    void refreshSession();
  }, [applyToDom, refreshSession]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <LaunchWashLoader />
        <RouteBarObserver />
        <CommandPalette />
        <ToastViewport />

        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/design" element={<DesignSystemPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />

          <Route
            path="/owner"
            element={
              <RequireAuth allowedRoles={['owner', 'manager']}>
                <OwnerDashboardPage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/employees"
            element={
              <RequireAuth allowedRoles={['owner', 'manager']}>
                <OwnerEmployeesPage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/settings"
            element={
              <RequireAuth allowedRoles={['owner', 'manager']}>
                <OwnerSettingsPage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/audit"
            element={
              <RequireAuth allowedRoles={['owner']}>
                <OwnerAuditPage />
              </RequireAuth>
            }
          />

          <Route
            path="/staff"
            element={
              <RequireAuth>
                <StaffDashboardPage />
              </RequireAuth>
            }
          />
          <Route
            path="/staff/profile"
            element={
              <RequireAuth>
                <StaffProfilePage />
              </RequireAuth>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
