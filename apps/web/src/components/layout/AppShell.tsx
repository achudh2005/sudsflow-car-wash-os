import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { PERMISSIONS } from '@sudsflow/shared';
import { useAuthStore } from '../../stores/useAuthStore';
import { useThemeStore } from '../../stores/useThemeStore';
import { apiRequest } from '../../lib/api';
import { Badge, Button } from '../carwash/ui';
import {
  FoamCannonIcon,
  SparkleGleamIcon,
  WashTunnelIcon,
} from '../carwash/CarWashIcons';

const OWNER_NAV = [
  { to: '/owner', label: 'Dashboard', end: true },
  { to: '/owner/orders', label: 'Live Bay Board', perm: PERMISSIONS.ORDERS_READ },
  { to: '/owner/customers', label: 'Customers', perm: PERMISSIONS.CUSTOMERS_READ },
  { to: '/owner/packages', label: 'Packages', perm: PERMISSIONS.PACKAGES_READ },
  { to: '/owner/finance', label: 'Finance & Invoices', perm: PERMISSIONS.FINANCE_REPORTS },
  { to: '/owner/whatsapp', label: 'WhatsApp', perm: PERMISSIONS.WHATSAPP_MANAGE },
  { to: '/owner/reminders', label: 'Reminders', perm: PERMISSIONS.WHATSAPP_MANAGE },
  { to: '/owner/growth', label: 'Growth & Loyalty', perm: PERMISSIONS.CUSTOMERS_READ },
  { to: '/owner/people', label: 'Performance & Salary', perm: PERMISSIONS.EMPLOYEES_READ },
  { to: '/owner/inventory', label: 'Inventory', perm: PERMISSIONS.INVENTORY_READ },
  { to: '/owner/reports', label: 'Reports & Daily', perm: PERMISSIONS.FINANCE_REPORTS },
  { to: '/owner/assistant', label: 'AI Assistant', perm: PERMISSIONS.AI_ASSISTANT },
  { to: '/owner/employees', label: 'Employees', perm: PERMISSIONS.EMPLOYEES_READ },
  { to: '/owner/attendance', label: 'Attendance', perm: PERMISSIONS.ATTENDANCE_MANAGE },
  { to: '/owner/audit', label: 'Audit Logs', perm: PERMISSIONS.AUDIT_READ },
  { to: '/owner/settings', label: 'Settings', perm: PERMISSIONS.SETTINGS_READ },
  { to: '/design', label: 'Design System' },
];

const STAFF_NAV = [
  { to: '/staff', label: 'My Bay', end: true },
  { to: '/staff/register', label: 'Check-In' },
  { to: '/staff/queue', label: 'Queue' },
  { to: '/staff/qc', label: 'QC Check' },
  { to: '/staff/attendance', label: 'Attendance' },
  { to: '/staff/profile', label: 'Profile' },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, clearSession, hasPermission } = useAuthStore();
  const { mode, setMode, outdoorMode, setOutdoorMode } = useThemeStore();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isOwnerArea = user?.roleSlug === 'owner' || user?.roleSlug === 'manager';

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    clearSession();
    navigate('/login');
  };

  const navItems = isOwnerArea
    ? OWNER_NAV.filter((item) => !item.perm || hasPermission(item.perm))
    : STAFF_NAV;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--sf-surface)]">
      {/* Desktop Owner Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-[var(--sf-border)] bg-[var(--sf-surface-raised)] p-4 justify-between">
        <div className="space-y-6">
          <Link to="/" className="flex items-center gap-2.5 px-2 py-1">
            <div className="w-9 h-9 rounded-xl bg-[var(--sf-accent)] text-[var(--sf-accent-contrast)] flex items-center justify-center">
              <WashTunnelIcon size={20} />
            </div>
            <div>
              <div className="font-bold text-base leading-none">SudsFlow</div>
              <div className="text-[11px] text-[var(--sf-text-muted)] mt-0.5">
                {user?.roleSlug.toUpperCase()} STUDIO
              </div>
            </div>
          </Link>

          <nav className="space-y-1" aria-label="Studio navigation">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium transition ${
                    isActive
                      ? 'bg-[var(--sf-aqua-glow)] text-[var(--sf-accent)] font-semibold'
                      : 'text-[var(--sf-text-muted)] hover:text-[var(--sf-text)] hover:bg-[var(--sf-border)]/30'
                  }`
                }
              >
                <FoamCannonIcon size={18} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="space-y-3 border-t border-[var(--sf-border)] pt-4">
          <div className="px-2">
            <p className="text-sm font-semibold truncate">{user?.fullName}</p>
            <p className="text-xs text-[var(--sf-text-muted)] truncate">{user?.phone}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={handleLogout} className="w-full">
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        <header className="sticky top-0 z-30 h-16 border-b border-[var(--sf-border)] bg-[var(--sf-surface-glass)] backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden min-h-[44px] min-w-[44px] rounded-xl border border-[var(--sf-border)] flex items-center justify-center"
              aria-label="Toggle navigation menu"
            >
              ☰
            </button>
            <span className="text-sm font-semibold hidden sm:inline">
              ABC Car Wash — Pala, Kerala
            </span>
            <Badge variant="aqua">Phase 1 · v0.1</Badge>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOutdoorMode(!outdoorMode)}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-medium border transition cursor-pointer ${
                outdoorMode
                  ? 'bg-amber-400 text-black border-black font-bold'
                  : 'border-[var(--sf-border)] text-[var(--sf-text-muted)]'
              }`}
              title="Toggle high-contrast Outdoor Sunlight Mode"
            >
              ☀ Outdoor
            </button>
            <button
              type="button"
              onClick={() => {
                setOutdoorMode(false);
                setMode(mode === 'dark' ? 'light' : 'dark');
              }}
              className="min-h-[40px] px-3 rounded-xl text-xs font-medium border border-[var(--sf-border)] cursor-pointer"
              aria-label="Toggle dark mode"
            >
              {mode === 'dark' ? '☾ Dark' : '☼ Light'}
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-[var(--sf-border)] bg-[var(--sf-surface-raised)] p-4 space-y-2">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-3 rounded-xl text-sm font-medium hover:bg-[var(--sf-aqua-glow)]"
              >
                {item.label}
              </NavLink>
            ))}
            <Button variant="secondary" size="sm" onClick={handleLogout} className="w-full mt-2">
              Sign Out
            </Button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--sf-border)] bg-[var(--sf-surface-raised)]/95 backdrop-blur-md flex justify-around py-1.5 px-2"
      >
        {navItems.slice(0, 4).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center min-h-[48px] px-3 rounded-xl text-[11px] font-medium ${
                isActive ? 'text-[var(--sf-accent)]' : 'text-[var(--sf-text-muted)]'
              }`
            }
          >
            <SparkleGleamIcon size={18} />
            <span className="mt-0.5 truncate max-w-[72px]">{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
