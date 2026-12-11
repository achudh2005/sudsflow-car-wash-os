import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { useAuthStore } from './stores/useAuthStore';
import { useThemeStore } from './stores/useThemeStore';
import { initNativeShell } from './lib/native';
import { flushOutbox } from './lib/outbox';
import { LaunchWashLoader, WaterLevelRouteBar, WheelDropletsLoader } from './components/carwash/WashLoaders';
import { ToastViewport } from './components/carwash/ui';
import { CommandPalette } from './components/layout/CommandPalette';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { HomePage } from './pages/public/HomePage';
import { AboutPage } from './pages/public/AboutPage';
import { PrivacyPolicyPage } from './pages/public/PrivacyPolicyPage';
import { NotFoundPage, PermissionDeniedPage } from './pages/public/StatusFallbackPages';
import { CustomerStatusPage } from './pages/public/CustomerStatusPage';
import { WashReportCardPage } from './pages/public/WashReportCardPage';
import { DesignSystemPage } from './pages/DesignSystemPage';
import { LoginPage } from './pages/auth/LoginPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { OwnerDashboardPage } from './pages/owner/OwnerDashboardPage';
import { OwnerOrdersBoardPage } from './pages/owner/OwnerOrdersBoardPage';
import { OwnerCustomersPage } from './pages/owner/OwnerCustomersPage';
import { OwnerPackagesPage } from './pages/owner/OwnerPackagesPage';
import { OwnerFinancePage } from './pages/owner/OwnerFinancePage';
import { OwnerWhatsappPage } from './pages/owner/OwnerWhatsappPage';
import { OwnerRemindersPage } from './pages/owner/OwnerRemindersPage';
import { OwnerGrowthPage } from './pages/owner/OwnerGrowthPage';
import { OwnerPeoplePage } from './pages/owner/OwnerPeoplePage';
import { OwnerInventoryPage } from './pages/owner/OwnerInventoryPage';
import { OwnerReportsPage } from './pages/owner/OwnerReportsPage';
import { OwnerAssistantPage } from './pages/owner/OwnerAssistantPage';
import { LoungeBoardPage } from './pages/public/LoungeBoardPage';
import { VirtualQueuePage } from './pages/public/VirtualQueuePage';
import { OwnerAttendancePage } from './pages/owner/OwnerAttendancePage';
import { OwnerEmployeesPage } from './pages/owner/OwnerEmployeesPage';
import { OwnerSettingsPage } from './pages/owner/OwnerSettingsPage';
import { OwnerAuditPage } from './pages/owner/OwnerAuditPage';
import { StaffDashboardPage } from './pages/staff/StaffDashboardPage';
import { StaffRegisterPage } from './pages/staff/StaffRegisterPage';
import { StaffQueuePage } from './pages/staff/StaffQueuePage';
import { StaffQcPage } from './pages/staff/StaffQcPage';
import { StaffAttendancePage } from './pages/staff/StaffAttendancePage';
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
    return <PermissionDeniedPage />;
  }

  return <AppShell>{children}</AppShell>;
}

function RouteBarObserver() {
  const location = useLocation();
  return <WaterLevelRouteBar active={false} key={location.pathname} />;
}

function NativeLifecycleBridge() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    void initNativeShell({
      onResume: () => {
        void qc.invalidateQueries();
        void flushOutbox().catch(() => {});
      },
      onDeepLink: (path) => {
        navigate(path);
      },
      onNetworkOnline: () => {
        void flushOutbox()
          .then(() => qc.invalidateQueries({ queryKey: ['orders'] }))
          .catch(() => {});
      },
    }).then((fn) => {
      cleanup = fn;
    });
    return () => cleanup?.();
  }, [navigate, qc]);

  return null;
}

export function App() {
  const refreshSession = useAuthStore((s) => s.refreshSession);
  const applyToDom = useThemeStore((s) => s.applyToDom);

  useEffect(() => {
    applyToDom();
    void refreshSession();
  }, [applyToDom, refreshSession]);

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
        <LaunchWashLoader />
        <RouteBarObserver />
        <NativeLifecycleBridge />
        <CommandPalette />
        <ToastViewport />

        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/status/:token" element={<CustomerStatusPage />} />
          <Route path="/report-card/:token" element={<WashReportCardPage />} />
          <Route path="/queue" element={<VirtualQueuePage />} />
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
            path="/owner/orders"
            element={
              <RequireAuth allowedRoles={['owner', 'manager']}>
                <OwnerOrdersBoardPage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/customers"
            element={
              <RequireAuth allowedRoles={['owner', 'manager']}>
                <OwnerCustomersPage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/packages"
            element={
              <RequireAuth allowedRoles={['owner', 'manager']}>
                <OwnerPackagesPage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/finance"
            element={
              <RequireAuth allowedRoles={['owner']}>
                <OwnerFinancePage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/whatsapp"
            element={
              <RequireAuth allowedRoles={['owner', 'manager']}>
                <OwnerWhatsappPage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/reminders"
            element={
              <RequireAuth allowedRoles={['owner', 'manager']}>
                <OwnerRemindersPage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/growth"
            element={
              <RequireAuth allowedRoles={['owner', 'manager']}>
                <OwnerGrowthPage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/people"
            element={
              <RequireAuth allowedRoles={['owner']}>
                <OwnerPeoplePage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/inventory"
            element={
              <RequireAuth allowedRoles={['owner', 'manager']}>
                <OwnerInventoryPage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/reports"
            element={
              <RequireAuth allowedRoles={['owner']}>
                <OwnerReportsPage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/assistant"
            element={
              <RequireAuth allowedRoles={['owner']}>
                <OwnerAssistantPage />
              </RequireAuth>
            }
          />
          <Route
            path="/lounge"
            element={
              <RequireAuth>
                <LoungeBoardPage />
              </RequireAuth>
            }
          />
          <Route
            path="/owner/attendance"
            element={
              <RequireAuth allowedRoles={['owner', 'manager']}>
                <OwnerAttendancePage />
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
            path="/staff/register"
            element={
              <RequireAuth>
                <StaffRegisterPage />
              </RequireAuth>
            }
          />
          <Route
            path="/staff/queue"
            element={
              <RequireAuth>
                <StaffQueuePage />
              </RequireAuth>
            }
          />
          <Route
            path="/staff/qc"
            element={
              <RequireAuth>
                <StaffQcPage />
              </RequireAuth>
            }
          />
          <Route
            path="/staff/attendance"
            element={
              <RequireAuth>
                <StaffAttendancePage />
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

          <Route path="/forbidden" element={<PermissionDeniedPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </BrowserRouter>
        </QueryClientProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export default App;
