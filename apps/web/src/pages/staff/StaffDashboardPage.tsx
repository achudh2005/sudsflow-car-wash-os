import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ORDER_STATUS_LABELS, type OrderStatus } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useAuthStore } from '../../stores/useAuthStore';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import { Badge, Button, Card } from '../../components/carwash/ui';
import { SparkleGleamIcon, WashTunnelIcon } from '../../components/carwash/CarWashIcons';

interface StaffOrder {
  id: string;
  plateFormatted: string;
  packageName: string;
  status: OrderStatus;
  bayNumber: string | null;
}

export function StaffDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const { isOnline, pendingCount } = useRealtimeSync();

  const { data: myJobs } = useQuery({
    queryKey: ['orders', 'mine'],
    queryFn: () => apiRequest<StaffOrder[]>('/api/orders?mine=true'),
  });

  return (
    <div className="space-y-5 max-w-xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant={isOnline ? 'mint' : 'coral'}>
              {isOnline ? 'Live Sync' : 'Offline Mode'}
            </Badge>
            {pendingCount > 0 && <Badge variant="gold">{pendingCount} Pending Sync</Badge>}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1">
            Hi, {user?.fullName.split(' ')[0]}
          </h1>
        </div>
        <div className="w-11 h-11 rounded-2xl bg-[var(--sf-aqua-glow)] text-[var(--sf-accent)] flex items-center justify-center">
          <WashTunnelIcon size={22} />
        </div>
      </div>

      <Link to="/staff/register" className="block" data-testid="staff-quick-checkin-cta">
        <Button size="staff" className="w-full shadow-lg">
          <SparkleGleamIcon size={22} />
          Quick Vehicle Check-In
        </Button>
      </Link>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/staff/queue">
          <Card className="text-center hover:border-[var(--sf-accent)] transition">
            <div className="text-sm font-bold">Vehicle Queue</div>
            <div className="text-xs text-[var(--sf-text-muted)] mt-0.5">All active bays</div>
          </Card>
        </Link>
        <Link to="/staff/qc">
          <Card className="text-center hover:border-[var(--sf-accent)] transition">
            <div className="text-sm font-bold">Quality Check</div>
            <div className="text-xs text-[var(--sf-text-muted)] mt-0.5">Inspect & pass</div>
          </Card>
        </Link>
      </div>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm">My Assigned Jobs</h2>
          <Link to="/staff/attendance" className="text-xs text-[var(--sf-accent)] hover:underline">
            Attendance →
          </Link>
        </div>
        {!myJobs || myJobs.length === 0 ? (
          <p className="text-xs text-[var(--sf-text-muted)]">
            No jobs currently assigned to you. Check the Vehicle Queue to pick up a bay.
          </p>
        ) : (
          <div className="space-y-2">
            {myJobs.slice(0, 5).map((job) => (
              <div
                key={job.id}
                className="flex items-center justify-between p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]"
              >
                <div>
                  <div className="font-mono font-bold text-sm">{job.plateFormatted}</div>
                  <div className="text-xs text-[var(--sf-text-muted)]">{job.packageName}</div>
                </div>
                <Badge variant="aqua">{ORDER_STATUS_LABELS[job.status]}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
