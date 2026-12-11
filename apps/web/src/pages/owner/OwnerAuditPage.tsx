import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_FEATURE_FLAGS,
  formatDateIST,
  formatINRFromPaise,
  type FeatureFlags,
} from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, EmptyState, ErrorState, Input } from '../../components/carwash/ui';
import { SoapSkeleton } from '../../components/carwash/WashLoaders';

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorRole: string | null;
  ipAddress: string | null;
  createdAt: string;
}

interface ApprovalItem {
  id: string;
  requestType: string;
  amountPaise: number;
  discountPercent: number;
  reason: string;
  status: string;
  createdAt: string;
}

interface IntegrityAlertItem {
  id: string;
  alertType: string;
  severity: string;
  summary: string;
  status: string;
  reviewNote: string | null;
  createdAt: string;
}

export function OwnerAuditPage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [vaultOrderId, setVaultOrderId] = useState('');
  const [vaultResult, setVaultResult] = useState<{
    orderNumber: string;
    disclaimer: string;
    records: Array<{ id: string; stage: string; angle: string; sha256Hash: string; hashValid: boolean }>;
  } | null>(null);

  const verifyVaultMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        orderNumber: string;
        disclaimer: string;
        records: Array<{ id: string; stage: string; angle: string; sha256Hash: string; hashValid: boolean }>;
      }>(`/api/orders/${vaultOrderId.trim()}/evidence`),
    onSuccess: (res) => setVaultResult(res),
  });

  const { data: featureFlags } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: () => apiRequest<FeatureFlags>('/api/settings/features'),
  });
  const approvalsEnabled = (featureFlags ?? DEFAULT_FEATURE_FLAGS).approvalWorkflows;

  const { data: approvals } = useQuery({
    queryKey: ['approvals'],
    queryFn: () => apiRequest<ApprovalItem[]>('/api/approvals'),
    enabled: approvalsEnabled,
  });

  const { data: alerts } = useQuery({
    queryKey: ['integrity-alerts'],
    queryFn: () => apiRequest<IntegrityAlertItem[]>('/api/approvals/integrity-alerts'),
    enabled: approvalsEnabled,
  });

  const decideMutation = useMutation({
    mutationFn: (vars: { id: string; decision: 'approved' | 'rejected' }) =>
      apiRequest(`/api/approvals/${vars.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision: vars.decision }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['approvals'] });
      pushToast({ title: 'Approval updated', variant: 'success' });
    },
  });

  const scanMutation = useMutation({
    mutationFn: () => apiRequest<IntegrityAlertItem[]>('/api/approvals/integrity-alerts/scan', { method: 'POST' }),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ['integrity-alerts'] });
      pushToast({
        title: 'Integrity scan complete',
        description: `${created.length} new alert(s) flagged.`,
        variant: 'default',
      });
    },
  });

  const reviewAlertMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/approvals/integrity-alerts/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ note: 'Reviewed by owner' }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['integrity-alerts'] });
      pushToast({ title: 'Alert marked reviewed', variant: 'success' });
    },
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => apiRequest<AuditRow[]>('/api/audit?limit=100'),
  });

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="gold">Append-Only · Immutable</Badge>
        <h1 className="text-2xl font-extrabold tracking-tight mt-1.5">Security & Audit Logs</h1>
        <p className="text-sm text-[var(--sf-text-muted)]">
          Every login, employee change, and settings update is permanently recorded.
        </p>
      </div>

      {approvalsEnabled && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">Discount, Void &amp; Refund Approvals</h2>
              <Badge variant="aqua">
                {(approvals ?? []).filter((a) => a.status === 'pending').length} pending
              </Badge>
            </div>
            {(approvals ?? []).length === 0 ? (
              <p className="text-xs text-[var(--sf-text-muted)]">No approval requests recorded.</p>
            ) : (
              <div className="space-y-2">
                {(approvals ?? []).slice(0, 8).map((a) => (
                  <div
                    key={a.id}
                    className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold uppercase">
                        {a.requestType.replace('_', ' ')} ·{' '}
                        {a.discountPercent > 0 ? `${a.discountPercent}%` : formatINRFromPaise(a.amountPaise)}
                      </div>
                      <div className="text-xs text-[var(--sf-text-muted)]">{a.reason}</div>
                    </div>
                    {a.status === 'pending' ? (
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          onClick={() => decideMutation.mutate({ id: a.id, decision: 'approved' })}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => decideMutation.mutate({ id: a.id, decision: 'rejected' })}
                        >
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <Badge variant={a.status === 'approved' ? 'mint' : 'coral'}>{a.status}</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">Integrity Monitor</h2>
              <Button
                size="sm"
                variant="secondary"
                loading={scanMutation.isPending}
                onClick={() => scanMutation.mutate()}
              >
                Run Integrity Scan
              </Button>
            </div>
            {(alerts ?? []).length === 0 ? (
              <p className="text-xs text-[var(--sf-text-muted)]">
                No anomalies flagged. Run a scan to check cash drawer variances, voids, and discounts.
              </p>
            ) : (
              <div className="space-y-2">
                {(alerts ?? []).slice(0, 8).map((al) => (
                  <div
                    key={al.id}
                    className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <Badge variant={al.severity === 'high' ? 'coral' : 'gold'}>
                          {al.severity}
                        </Badge>
                        <span className="text-xs font-semibold">{al.alertType.replace('_', ' ')}</span>
                      </div>
                      <div className="text-xs text-[var(--sf-text-muted)]">{al.summary}</div>
                    </div>
                    {al.status === 'open' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => reviewAlertMutation.mutate(al.id)}
                      >
                        Mark Reviewed
                      </Button>
                    ) : (
                      <Badge variant="mint">Reviewed</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">
          <SoapSkeleton className="h-14 rounded-xl" />
          <SoapSkeleton className="h-14 rounded-xl" />
          <SoapSkeleton className="h-14 rounded-xl" />
        </div>
      ) : isError ? (
        <ErrorState message="Could not load audit logs." onRetry={() => refetch()} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="No audit events yet" description="System actions will appear here." />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--sf-surface)] border-b border-[var(--sf-border)] text-xs uppercase text-[var(--sf-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border)]">
                {data.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--sf-surface)]/50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{log.action}</td>
                    <td className="px-4 py-3 text-xs">{log.entityType}</td>
                    <td className="px-4 py-3 text-xs">{log.actorRole ?? 'system'}</td>
                    <td className="px-4 py-3 text-xs text-[var(--sf-text-muted)]">
                      {formatDateIST(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {(featureFlags ?? DEFAULT_FEATURE_FLAGS).evidenceVault && (
        <Card className="space-y-3">
          <h2 className="font-bold text-sm">Evidence Vault (Tamper-Evident Condition Reports)</h2>
          <p className="text-xs text-[var(--sf-text-muted)]">
            Verify SHA-256 hashes of check-in and delivery photos/videos for any order.
          </p>
          <div className="flex flex-wrap gap-2">
            <Input
              label="Order ID (UUID)"
              value={vaultOrderId}
              onChange={(e) => setVaultOrderId(e.target.value)}
              placeholder="Paste order UUID..."
            />
            <div className="flex items-end">
              <Button
                size="sm"
                loading={verifyVaultMutation.isPending}
                onClick={() => verifyVaultMutation.mutate()}
                disabled={!vaultOrderId.trim()}
              >
                Verify Evidence Hashes
              </Button>
            </div>
          </div>
          {vaultResult && (
            <div className="space-y-2 pt-2">
              <div className="text-xs text-[var(--sf-text-muted)]">{vaultResult.disclaimer}</div>
              {vaultResult.records.map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] flex items-center justify-between text-xs"
                >
                  <span className="font-mono">
                    {r.stage} · {r.angle} · {r.sha256Hash.slice(0, 16)}…
                  </span>
                  <Badge variant={r.hashValid ? 'mint' : 'coral'}>
                    {r.hashValid ? 'SHA-256 Valid' : 'Tamper Detected'}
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
