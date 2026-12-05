import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatINRFromPaise, type AccountingSummary } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { Badge, Button, Card } from '../../components/carwash/ui';

interface AnalyticsData {
  totalOrders: number;
  dailySeries: Array<{
    date: string;
    vehicles: number;
    revenuePaise: number;
    expensePaise: number;
  }>;
  popularPackages: Array<{ name: string; count: number; revenuePaise: number }>;
}

interface DailyReportData {
  date: string;
  vehicles: { received: number; completed: number; pending: number };
  accounting: AccountingSummary;
  attendance: { present: number; totalActive: number };
  newCustomersCount: number;
  alerts: { lowStockCount: number; openComplaintsCount: number; failedWhatsappCount: number };
}

export function OwnerReportsPage() {
  const { data: analytics } = useQuery({
    queryKey: ['reports-analytics'],
    queryFn: () => apiRequest<AnalyticsData>('/api/reports/analytics'),
  });

  const { data: daily } = useQuery({
    queryKey: ['reports-daily'],
    queryFn: () => apiRequest<DailyReportData>('/api/reports/daily'),
  });

  const chartData = (analytics?.dailySeries ?? []).slice(-14).map((d) => ({
    date: d.date.slice(5),
    Vehicles: d.vehicles,
    RevenueINR: Math.round(d.revenuePaise / 100),
    ExpenseINR: Math.round(d.expensePaise / 100),
  }));

  const exportCsv = () => {
    const rows = [
      ['Date', 'Vehicles', 'Revenue (INR)', 'Expenses (INR)'],
      ...(analytics?.dailySeries ?? []).map((d) => [
        d.date,
        String(d.vehicles),
        String(d.revenuePaise / 100),
        String(d.expensePaise / 100),
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sudsflow-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Badge variant="aqua">Business Intelligence</Badge>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1.5">
            Reports, Analytics &amp; Daily Summary
          </h1>
        </div>
        <Button size="sm" onClick={exportCsv}>
          Export CSV
        </Button>
      </div>

      {daily && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm">Automated Daily Business Report ({daily.date})</h2>
            <Badge variant="mint">
              Staff Present: {daily.attendance.present}/{daily.attendance.totalActive}
            </Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]">
              <div className="text-xs text-[var(--sf-text-muted)]">Vehicles Today</div>
              <div className="text-xl font-extrabold tabular-nums mt-0.5">
                {daily.vehicles.received} ({daily.vehicles.completed} done)
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]">
              <div className="text-xs text-[var(--sf-text-muted)]">Paid Cash Today</div>
              <div className="text-xl font-extrabold tabular-nums mt-0.5 text-[var(--sf-mint)]">
                {formatINRFromPaise(daily.accounting.paidCashPaise)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]">
              <div className="text-xs text-[var(--sf-text-muted)]">Expenses Today</div>
              <div className="text-xl font-extrabold tabular-nums mt-0.5 text-[var(--sf-coral)]">
                {formatINRFromPaise(daily.accounting.directCostsPaise + daily.accounting.operatingExpensesPaise)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]">
              <div className="text-xs text-[var(--sf-text-muted)]">Alerts</div>
              <div className="text-xs font-semibold mt-1">
                {daily.alerts.lowStockCount} Low Stock · {daily.alerts.openComplaintsCount} Complaints
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="space-y-3">
          <h2 className="font-bold text-sm">14-Day Revenue vs Expenses (₹)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="date" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Bar dataKey="RevenueINR" fill="#00b8d9" radius={[4, 4, 0, 0]} />
                <Bar dataKey="ExpenseINR" fill="#e5484d" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-bold text-sm">Popular Packages (Last 30 Days)</h2>
          <div className="divide-y divide-[var(--sf-border)]">
            {(analytics?.popularPackages ?? []).map((p) => (
              <div key={p.name} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold">{p.name}</span>
                <div className="flex items-center gap-3">
                  <Badge>{p.count} washes</Badge>
                  <span className="font-bold tabular-nums">{formatINRFromPaise(p.revenuePaise)}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
