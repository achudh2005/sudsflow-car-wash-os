import { useQuery } from '@tanstack/react-query';
import { formatDateIST } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { Badge, Card, EmptyState, ErrorState } from '../../components/carwash/ui';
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

export function OwnerAuditPage() {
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
    </div>
  );
}
