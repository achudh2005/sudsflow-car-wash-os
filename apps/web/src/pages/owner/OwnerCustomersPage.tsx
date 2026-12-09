import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateIST, formatINRFromPaise } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { shareOrDownloadTextFile } from '../../lib/native';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, EmptyState, Input, Modal } from '../../components/carwash/ui';
import { SoapSkeleton } from '../../components/carwash/WashLoaders';

interface CustomerRow {
  id: string;
  customerCode: string;
  fullName: string;
  phone: string;
  segment: string;
  totalVisits: number;
  totalSpentPaise: number;
}

interface CustomerDetail extends CustomerRow {
  email: string | null;
  address: string | null;
  vehicles: Array<{
    id: string;
    plateFormatted: string;
    brand: string;
    model: string;
    category: string;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    totalPaise: number;
    createdAt: string;
  }>;
}

const SEGMENTS = [
  { key: 'all', label: 'All' },
  { key: 'vip', label: 'VIP' },
  { key: 'regular', label: 'Regular' },
  { key: 'new', label: 'New' },
  { key: 'overdue_21d', label: 'Overdue 21d+' },
  { key: 'lost_60d', label: 'Lost 60d+' },
] as const;

export function OwnerCustomersPage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmAnonymize, setConfirmAnonymize] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['customers', search],
    queryFn: () =>
      apiRequest<CustomerRow[]>(
        `/api/customers${search ? `?search=${encodeURIComponent(search)}` : ''}`,
      ),
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['customer-detail', selectedId],
    queryFn: () => apiRequest<CustomerDetail>(`/api/customers/${selectedId}`),
    enabled: Boolean(selectedId),
  });

  const anonymizeMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/customers/${id}/dpdp-anonymize`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['customer-detail', selectedId] });
      pushToast({
        title: 'Customer PII anonymized',
        description: 'Consents revoked; GST invoice history preserved.',
      });
      setConfirmAnonymize(false);
    },
    onError: (err: Error) => {
      pushToast({ title: 'Could not anonymize', description: err.message });
    },
  });

  const handleDpdpExport = async (cust: CustomerDetail) => {
    try {
      const payload = await apiRequest<Record<string, unknown>>(
        `/api/customers/${cust.id}/dpdp-export`,
      );
      await shareOrDownloadTextFile({
        filename: `${cust.customerCode}-dpdp-export.json`,
        content: JSON.stringify(payload, null, 2),
        mimeType: 'application/json',
        title: `DPDP Export - ${cust.customerCode}`,
      });
      pushToast({ title: 'DPDP data exported' });
    } catch (err) {
      pushToast({
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Unable to export data',
      });
    }
  };

  const filtered = (data ?? []).filter(
    (c) => segmentFilter === 'all' || c.segment === segmentFilter,
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Customer CRM</h1>
        <p className="text-sm text-[var(--sf-text-muted)]">
          Search customers, inspect vehicle &amp; wash history, and manage India DPDP privacy.
        </p>
      </div>

      <div className="space-y-3">
        <Input
          placeholder="Search by customer name, phone, or code..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex flex-wrap gap-1.5">
          {SEGMENTS.map((seg) => (
            <Button
              key={seg.key}
              size="sm"
              variant={segmentFilter === seg.key ? 'primary' : 'secondary'}
              onClick={() => setSegmentFilter(seg.key)}
            >
              {seg.label}
            </Button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <SoapSkeleton className="h-48 rounded-2xl" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching customers"
          description="Try clearing the search query or switching CRM segment."
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelectedId(c.id);
                setConfirmAnonymize(false);
              }}
              className="text-left cursor-pointer"
            >
              <Card className="space-y-2 hover:border-[var(--sf-accent)] transition-colors h-full">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">{c.fullName}</span>
                  <Badge variant={c.segment === 'vip' ? 'gold' : 'aqua'}>
                    {c.segment.toUpperCase()}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--sf-text-muted)]">
                  {c.customerCode} · {c.phone}
                </p>
                <div className="flex justify-between text-xs pt-1 border-t border-[var(--sf-border)]">
                  <span>{c.totalVisits} visits</span>
                  <span className="font-bold tabular-nums">
                    {formatINRFromPaise(c.totalSpentPaise)}
                  </span>
                </div>
              </Card>
            </button>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selectedId)}
        onClose={() => {
          setSelectedId(null);
          setConfirmAnonymize(false);
        }}
        title={detail ? `${detail.fullName} · ${detail.customerCode}` : 'Customer Profile'}
      >
        {detailLoading || !detail ? (
          <SoapSkeleton className="h-40 rounded-xl" />
        ) : (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] text-xs">
              <div>
                <div className="text-[var(--sf-text-muted)]">Phone</div>
                <div className="font-semibold">{detail.phone}</div>
              </div>
              <div>
                <div className="text-[var(--sf-text-muted)]">Lifetime Spend</div>
                <div className="font-bold tabular-nums">
                  {formatINRFromPaise(detail.totalSpentPaise)} ({detail.totalVisits} visits)
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-xs uppercase text-[var(--sf-text-muted)]">
                Vehicles ({detail.vehicles.length})
              </div>
              {detail.vehicles.length === 0 ? (
                <p className="text-xs text-[var(--sf-text-muted)]">No vehicles registered.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {detail.vehicles.map((v) => (
                    <Badge key={v.id} variant="aqua">
                      {v.plateFormatted} · {v.brand} {v.model}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-xs uppercase text-[var(--sf-text-muted)]">
                Recent Orders ({detail.orders.length})
              </div>
              <div className="max-h-40 overflow-y-auto divide-y divide-[var(--sf-border)]">
                {detail.orders.slice(0, 6).map((o) => (
                  <div key={o.id} className="py-2 flex items-center justify-between text-xs">
                    <span>
                      <strong className="font-mono">{o.orderNumber}</strong> · {formatDateIST(o.createdAt)}
                    </span>
                    <span className="tabular-nums font-semibold">
                      {formatINRFromPaise(o.totalPaise)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--sf-border)] space-y-2">
              <div className="font-semibold text-xs uppercase text-[var(--sf-text-muted)]">
                India DPDP Privacy Controls
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => void handleDpdpExport(detail)}>
                  Export DPDP JSON
                </Button>
                {!confirmAnonymize ? (
                  <Button size="sm" variant="danger" onClick={() => setConfirmAnonymize(true)}>
                    Anonymize PII
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="danger"
                    loading={anonymizeMutation.isPending}
                    onClick={() => anonymizeMutation.mutate(detail.id)}
                  >
                    Confirm Anonymize
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
