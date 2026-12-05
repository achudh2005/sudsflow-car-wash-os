import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateIST } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card } from '../../components/carwash/ui';

interface RemindersResponse {
  rules: Array<{
    id: string;
    name: string;
    daysAfterWash: number;
    templateKey: string;
    isMarketing: boolean;
    isActive: boolean;
  }>;
  jobs: Array<{
    job: { id: string; scheduledFor: string; status: string; cancelledReason: string | null };
    customerName: string;
    ruleName: string;
  }>;
  funnel: { scheduled: number; sent: number; cancelled: number; totalDeliveredOrders: number };
}

export function OwnerRemindersPage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const { data } = useQuery({
    queryKey: ['reminders'],
    queryFn: () => apiRequest<RemindersResponse>('/api/reminders'),
  });

  const runDueMutation = useMutation({
    mutationFn: () => apiRequest<{ sentCount: number; cancelledCount: number }>('/api/reminders/run-due', { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['reminders'] });
      pushToast({ title: `Processed: ${res.sentCount} sent, ${res.cancelledCount} cancelled` });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Badge variant="aqua">Automated Retention</Badge>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1.5">
            14/21-Day Reminder Scheduler
          </h1>
          <p className="text-sm text-[var(--sf-text-muted)]">
            Automatically cancels on customer return, enforces opt-out &amp; monthly frequency caps.
          </p>
        </div>
        <Button onClick={() => runDueMutation.mutate()} loading={runDueMutation.isPending}>
          Run Due Reminders Now
        </Button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card>
          <p className="text-xs text-[var(--sf-text-muted)]">Scheduled</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1">{data?.funnel.scheduled ?? 0}</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--sf-text-muted)]">Sent</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1 text-[var(--sf-mint)]">{data?.funnel.sent ?? 0}</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--sf-text-muted)]">Cancelled (Returned/Opt-out)</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1 text-[var(--sf-gold)]">{data?.funnel.cancelled ?? 0}</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--sf-text-muted)]">Completed Washes</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1">{data?.funnel.totalDeliveredOrders ?? 0}</p>
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Active Reminder Rules</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {(data?.rules ?? []).map((r) => (
            <div key={r.id} className="p-3.5 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] flex items-center justify-between">
              <div>
                <div className="font-semibold text-sm">{r.name}</div>
                <div className="text-xs text-[var(--sf-text-muted)]">Day {r.daysAfterWash} · {r.templateKey}</div>
              </div>
              <Badge variant={r.isActive ? 'mint' : 'default'}>{r.isActive ? 'Active' : 'Paused'}</Badge>
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Reminder Jobs</h2>
        <div className="divide-y divide-[var(--sf-border)]">
          {(data?.jobs ?? []).slice(0, 15).map((j) => (
            <div key={j.job.id} className="py-2.5 flex items-center justify-between text-xs">
              <div>
                <span className="font-semibold">{j.customerName}</span> · {j.ruleName}
                {j.job.cancelledReason && <span className="text-[var(--sf-text-muted)] ml-2">({j.job.cancelledReason})</span>}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[var(--sf-text-muted)]">{formatDateIST(j.job.scheduledFor)}</span>
                <Badge variant={j.job.status === 'sent' ? 'mint' : j.job.status === 'cancelled' ? 'coral' : 'aqua'}>
                  {j.job.status}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
