import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_FEATURE_FLAGS, formatDateIST, type FeatureFlags } from '@sudsflow/shared';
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

  const { data: featureFlags } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: () => apiRequest<FeatureFlags>('/api/settings/features'),
  });
  const docExpiryEnabled = (featureFlags ?? DEFAULT_FEATURE_FLAGS).documentExpiry;

  const { data: expiringDocs } = useQuery({
    queryKey: ['vehicles-expiring'],
    queryFn: () =>
      apiRequest<
        Array<{
          vehicleId: string;
          plateFormatted: string;
          customerName: string;
          docType: string;
          dueDate: string;
          daysRemaining: number;
        }>
      >('/api/vehicles/expiring?withinDays=30'),
    enabled: docExpiryEnabled,
  });

  const runDocRemindersMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ sent: number; skippedOptOut: number; deduplicated: number }>(
        '/api/vehicles/doc-reminders/run',
        { method: 'POST', body: JSON.stringify({}) },
      ),
    onSuccess: (res) => {
      pushToast({
        title: `Doc reminders: ${res.sent} sent, ${res.deduplicated} skipped (already sent)`,
        variant: 'success',
      });
    },
  });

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

      {docExpiryEnabled && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-sm">Vehicle Document Expiry (30 / 7 / 1 Day)</h2>
              <p className="text-xs text-[var(--sf-text-muted)]">
                Insurance, PUC, service, and fitness expiry tracking with opt-out respect.
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              loading={runDocRemindersMutation.isPending}
              onClick={() => runDocRemindersMutation.mutate()}
            >
              Run Doc Reminders
            </Button>
          </div>
          {(expiringDocs ?? []).length === 0 ? (
            <p className="text-xs text-[var(--sf-text-muted)]">
              No vehicles expiring within the next 30 days.
            </p>
          ) : (
            <div className="divide-y divide-[var(--sf-border)]">
              {(expiringDocs ?? []).slice(0, 12).map((d) => (
                <div
                  key={`${d.vehicleId}-${d.docType}`}
                  className="py-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-semibold">{d.plateFormatted}</span> · {d.customerName} ·{' '}
                    <span className="uppercase font-medium">{d.docType}</span>
                  </div>
                  <Badge variant={d.daysRemaining <= 1 ? 'coral' : d.daysRemaining <= 7 ? 'gold' : 'aqua'}>
                    {d.daysRemaining < 0
                      ? `Expired (${d.dueDate})`
                      : `${d.daysRemaining}d left (${d.dueDate})`}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
