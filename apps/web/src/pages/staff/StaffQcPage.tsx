import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORDER_STATUS } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, EmptyState, Input } from '../../components/carwash/ui';

interface ChecklistItem {
  id: string;
  label: string;
}

interface QcOrder {
  id: string;
  orderNumber: string;
  plateFormatted: string;
  packageName: string;
}

export function StaffQcPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const selectedId = params.get('orderId') ?? '';

  const { data: orders } = useQuery({
    queryKey: ['orders', 'qc'],
    queryFn: () => apiRequest<QcOrder[]>(`/api/orders?status=${ORDER_STATUS.QUALITY_CHECK}`),
  });

  const { data: items } = useQuery({
    queryKey: ['qc-checklist'],
    queryFn: () => apiRequest<ChecklistItem[]>('/api/orders/qc-checklist'),
  });

  const [orderId, setOrderId] = useState(selectedId);
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!orderId && orders?.length) {
      setOrderId(orders[0]!.id);
    }
  }, [orders, orderId]);

  useEffect(() => {
    if (items) {
      const next: Record<string, boolean> = {};
      for (const it of items) next[it.id] = true;
      setCheckedMap(next);
    }
  }, [items]);

  const submitMutation = useMutation({
    mutationFn: (passed: boolean) =>
      apiRequest(`/api/orders/${orderId}/quality-check`, {
        method: 'POST',
        body: JSON.stringify({
          passed,
          returnToStage: passed ? undefined : ORDER_STATUS.EXTERIOR_CLEANING,
          results: (items ?? []).map((it) => ({
            itemId: it.id,
            label: it.label,
            ok: Boolean(checkedMap[it.id]),
          })),
          notes,
        }),
      }),
    onSuccess: (_data, passed) => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      pushToast({
        title: passed ? 'QC Passed — Ready for Pickup!' : 'QC Failed — Returned to Wash Bay',
      });
      navigate('/staff/queue');
    },
  });

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div>
        <Badge variant="gold">Quality Gate</Badge>
        <h1 className="text-2xl font-extrabold tracking-tight mt-1">Quality Inspection</h1>
      </div>

      {!orders || orders.length === 0 ? (
        <EmptyState
          title="No vehicles awaiting Quality Check"
          description="Vehicles move here once washing is marked completed."
        />
      ) : (
        <Card className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">Vehicle in QC</label>
            <select
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className="w-full min-h-[48px] px-3 rounded-xl bg-[var(--sf-surface-raised)] border border-[var(--sf-border)] font-semibold"
            >
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.plateFormatted} — {o.packageName} ({o.orderNumber})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            {(items ?? []).map((it) => {
              const ok = Boolean(checkedMap[it.id]);
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => setCheckedMap((p) => ({ ...p, [it.id]: !ok }))}
                  className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-left flex items-center justify-between transition cursor-pointer ${
                    ok
                      ? 'border-teal-500/40 bg-teal-500/10'
                      : 'border-rose-500/40 bg-rose-500/10'
                  }`}
                >
                  <span className="text-sm font-medium">{it.label}</span>
                  <span className="text-sm font-bold">{ok ? '✓ Pass' : '✕ Fail'}</span>
                </button>
              );
            })}
          </div>

          <Input
            label="Inspector Notes (Optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any streaks or rework notes..."
          />

          <div className="grid grid-cols-2 gap-3 pt-2">
            <Button
              size="staff"
              variant="danger"
              loading={submitMutation.isPending}
              onClick={() => submitMutation.mutate(false)}
            >
              Fail & Return
            </Button>
            <Button
              size="staff"
              loading={submitMutation.isPending}
              onClick={() => submitMutation.mutate(true)}
            >
              Pass QC
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
