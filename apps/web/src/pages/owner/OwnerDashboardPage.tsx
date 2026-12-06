import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ORDER_STATUS_LABELS, type OrderStatus } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import { Badge, Button, Card } from '../../components/carwash/ui';
import { SoapSkeleton } from '../../components/carwash/WashLoaders';

interface OverviewResponse {
  counts: {
    received: number;
    waiting: number;
    washing: number;
    qualityCheck: number;
    readyForPickup: number;
    deliveredToday: number;
  };
  staff: {
    totalEmployees: number;
    presentToday: number;
  };
  recentActivity: Array<{
    id: string;
    orderNumber: string;
    plateFormatted: string;
    packageName: string;
    status: OrderStatus;
    customerName: string;
  }>;
}

export function OwnerDashboardPage() {
  const { isOnline } = useRealtimeSync();

  const { data: overview, isLoading } = useQuery({
    queryKey: ['owner-overview'],
    queryFn: () => apiRequest<OverviewResponse>('/api/orders/overview'),
  });

  const stats = [
    { label: 'Received', value: overview?.counts.received ?? 0, tone: 'aqua' as const },
    { label: 'Waiting', value: overview?.counts.waiting ?? 0, tone: 'default' as const },
    { label: 'Being Washed', value: overview?.counts.washing ?? 0, tone: 'aqua' as const },
    { label: 'Quality Check', value: overview?.counts.qualityCheck ?? 0, tone: 'gold' as const },
    { label: 'Ready for Pickup', value: overview?.counts.readyForPickup ?? 0, tone: 'mint' as const },
    { label: 'Delivered Today', value: overview?.counts.deliveredToday ?? 0, tone: 'mint' as const },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant={isOnline ? 'mint' : 'coral'}>
              {isOnline ? '● Live Studio Overview' : 'Reconnecting...'}
            </Badge>
            <Badge variant="aqua">
              Staff Present: {overview?.staff.presentToday ?? 0}/{overview?.staff.totalEmployees ?? 0}
            </Badge>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1.5">
            Owner Command Center
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/owner/orders">
            <Button size="sm">Open Live Bay Board</Button>
          </Link>
          <Link to="/owner/employees">
            <Button size="sm" variant="secondary">Manage Team</Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3" data-testid="owner-kpi-grid">
        {stats.map((st) => (
          <Card key={st.label} className="p-4">
            <p className="text-xs font-medium text-[var(--sf-text-muted)]">{st.label}</p>
            {isLoading ? (
              <SoapSkeleton className="h-8 w-12 mt-2 rounded-lg" />
            ) : (
              <p className="text-3xl font-extrabold tabular-nums mt-1">{st.value}</p>
            )}
          </Card>
        ))}
      </div>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Live Shop Activity</h2>
          <Link to="/owner/orders" className="text-xs text-[var(--sf-accent)] hover:underline">
            View all orders →
          </Link>
        </div>
        <div className="divide-y divide-[var(--sf-border)]">
          {(overview?.recentActivity ?? []).slice(0, 8).map((item) => (
            <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
              <div>
                <span className="font-mono font-bold text-sm">{item.plateFormatted}</span>
                <span className="text-xs text-[var(--sf-text-muted)] ml-2">
                  {item.packageName} · {item.customerName}
                </span>
              </div>
              <Badge variant="aqua">{ORDER_STATUS_LABELS[item.status]}</Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
