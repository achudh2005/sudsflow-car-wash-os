import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { formatINRFromPaise } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { Badge, Button, Card } from '../../components/carwash/ui';
import { SoapSkeleton } from '../../components/carwash/WashLoaders';
import { SparkleGleamIcon, WashTunnelIcon } from '../../components/carwash/CarWashIcons';

interface EmployeeRow {
  id: string;
  fullName: string;
  designation: string;
  roleSlug: string;
  baseSalaryPaise: number;
  isActive: boolean;
}

export function OwnerDashboardPage() {
  const { data: employees, isLoading } = useQuery({
    queryKey: ['employees'],
    queryFn: () => apiRequest<EmployeeRow[]>('/api/employees'),
  });

  const { data: studio } = useQuery({
    queryKey: ['public-studio'],
    queryFn: () => apiRequest<{ carsWashedCount: number; businessName: string }>('/api/public/studio'),
  });

  const activeStaff = employees?.filter((e) => e.isActive).length ?? 0;
  const totalPayrollPaise =
    employees?.filter((e) => e.isActive).reduce((acc, e) => acc + e.baseSalaryPaise, 0) ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Badge variant="mint">Studio Online</Badge>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1.5">
            {studio?.businessName ?? 'Owner Command Center'}
          </h1>
          <p className="text-sm text-[var(--sf-text-muted)]">
            Phase 1 Foundation active — Workforce, RBAC, Security & Settings are live.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/owner/employees">
            <Button size="sm">Manage Team</Button>
          </Link>
          <Link to="/owner/settings">
            <Button size="sm" variant="secondary">
              Studio Settings
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <p className="text-xs font-medium text-[var(--sf-text-muted)] uppercase">
            Total Vehicles Washed
          </p>
          <p className="text-3xl font-extrabold tabular-nums mt-2">
            {studio?.carsWashedCount ?? '—'}
          </p>
          <p className="text-xs text-[var(--sf-mint)] mt-1">From PostgreSQL records</p>
        </Card>

        <Card>
          <p className="text-xs font-medium text-[var(--sf-text-muted)] uppercase">Active Staff</p>
          {isLoading ? (
            <SoapSkeleton className="h-9 w-20 mt-2 rounded-xl" />
          ) : (
            <p className="text-3xl font-extrabold tabular-nums mt-2">{activeStaff}</p>
          )}
          <p className="text-xs text-[var(--sf-text-muted)] mt-1">Role-isolated accounts</p>
        </Card>

        <Card>
          <p className="text-xs font-medium text-[var(--sf-text-muted)] uppercase">
            Monthly Base Payroll
          </p>
          {isLoading ? (
            <SoapSkeleton className="h-9 w-32 mt-2 rounded-xl" />
          ) : (
            <p className="text-3xl font-extrabold tabular-nums mt-2">
              {formatINRFromPaise(totalPayrollPaise)}
            </p>
          )}
          <p className="text-xs text-[var(--sf-text-muted)] mt-1">Stored in integer paise</p>
        </Card>

        <Card>
          <p className="text-xs font-medium text-[var(--sf-text-muted)] uppercase">Security & Audit</p>
          <p className="text-3xl font-extrabold mt-2 flex items-center gap-2">
            <SparkleGleamIcon className="text-[var(--sf-accent)]" size={24} />
            <span>RBAC</span>
          </p>
          <Link to="/owner/audit" className="text-xs text-[var(--sf-accent)] hover:underline mt-1 inline-block">
            View immutable audit log →
          </Link>
        </Card>
      </div>

      <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--sf-aqua-glow)] text-[var(--sf-accent)] flex items-center justify-center shrink-0">
            <WashTunnelIcon size={24} />
          </div>
          <div>
            <h2 className="font-bold">Next in Phase 2: Live Operations Core</h2>
            <p className="text-sm text-[var(--sf-text-muted)]">
              Quick plate check-in, 9-stage status machine, QC checklist, live Bay/Kanban board,
              WebSockets, and Staff Attendance.
            </p>
          </div>
        </div>
        <Link to="/design">
          <Button variant="secondary" size="sm">
            Explore /design
          </Button>
        </Link>
      </Card>
    </div>
  );
}
