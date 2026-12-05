import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ORDER_STATUS,
  ORDER_STATUS_LABELS,
  formatINRFromPaise,
  type OrderStatus,
} from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, Input, Modal } from '../../components/carwash/ui';
import { SoapSkeleton } from '../../components/carwash/WashLoaders';

interface BoardOrder {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  bayNumber: string | null;
  keyTagNumber: string | null;
  plateFormatted: string;
  vehicleBrand: string;
  vehicleModel: string;
  customerName: string;
  packageName: string;
  totalPaise: number;
}

interface AssigneeOption {
  employeeId: string;
  fullName: string;
  designation: string;
  activeJobs: number;
}

const KANBAN_COLUMNS: Array<{ title: string; statuses: OrderStatus[] }> = [
  { title: 'Received & Waiting', statuses: [ORDER_STATUS.RECEIVED, ORDER_STATUS.WAITING] },
  {
    title: 'Washing Bays',
    statuses: [
      ORDER_STATUS.WASHING_STARTED,
      ORDER_STATUS.EXTERIOR_CLEANING,
      ORDER_STATUS.INTERIOR_CLEANING,
      ORDER_STATUS.WASHING_COMPLETED,
    ],
  },
  { title: 'Quality Check', statuses: [ORDER_STATUS.QUALITY_CHECK] },
  { title: 'Ready for Pickup', statuses: [ORDER_STATUS.READY_FOR_PICKUP] },
];

export function OwnerOrdersBoardPage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const { isOnline } = useRealtimeSync();

  const [view, setView] = useState<'kanban' | 'bay' | 'list'>('kanban');
  const [search, setSearch] = useState('');
  const [assignOrderId, setAssignOrderId] = useState<string | null>(null);

  const { data: orders, isLoading } = useQuery({
    queryKey: ['orders', 'board', search],
    queryFn: () =>
      apiRequest<BoardOrder[]>(
        `/api/orders${search ? `?search=${encodeURIComponent(search)}` : ''}`,
      ),
  });

  const { data: recommendList } = useQuery({
    queryKey: ['recommend-assignee'],
    queryFn: () => apiRequest<AssigneeOption[]>('/api/orders/recommend-assignee'),
    enabled: Boolean(assignOrderId),
  });

  const assignMutation = useMutation({
    mutationFn: ({ orderId, employeeId }: { orderId: string; employeeId: string }) =>
      apiRequest(`/api/orders/${orderId}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          assignments: [{ employeeId, roleInJob: 'washer', taskName: 'Full Wash & Dry' }],
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      pushToast({ title: 'Staff assigned to vehicle' });
      setAssignOrderId(null);
    },
  });

  const activeOrders = (orders ?? []).filter((o) => o.status !== ORDER_STATUS.DELIVERED);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant={isOnline ? 'mint' : 'coral'}>
              {isOnline ? 'Live Board' : 'Reconnecting'}
            </Badge>
            <Badge variant="aqua">{activeOrders.length} Active Vehicles</Badge>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1">Service Orders & Bays</h1>
        </div>
        <div className="flex gap-1.5">
          {(['kanban', 'bay', 'list'] as const).map((v) => (
            <Button
              key={v}
              size="sm"
              variant={view === v ? 'primary' : 'secondary'}
              onClick={() => setView(v)}
              className="capitalize"
            >
              {v}
            </Button>
          ))}
        </div>
      </div>

      <Input
        placeholder="Search plate, order #, or customer..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {isLoading ? (
        <div className="grid sm:grid-cols-4 gap-4">
          <SoapSkeleton className="h-64 rounded-2xl" />
          <SoapSkeleton className="h-64 rounded-2xl" />
          <SoapSkeleton className="h-64 rounded-2xl" />
          <SoapSkeleton className="h-64 rounded-2xl" />
        </div>
      ) : view === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {KANBAN_COLUMNS.map((col) => {
            const colOrders = activeOrders.filter((o) => col.statuses.includes(o.status));
            return (
              <div key={col.title} className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-sm font-bold">{col.title}</h2>
                  <Badge>{colOrders.length}</Badge>
                </div>
                <div className="space-y-2.5">
                  {colOrders.map((o) => (
                    <Card key={o.id} className="p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-sm">{o.plateFormatted}</span>
                        {o.bayNumber && <Badge variant="aqua">{o.bayNumber}</Badge>}
                      </div>
                      <p className="text-xs text-[var(--sf-text-muted)]">
                        {o.packageName} · {o.customerName}
                      </p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs font-bold tabular-nums">
                          {formatINRFromPaise(o.totalPaise)}
                        </span>
                        <Button size="sm" variant="secondary" onClick={() => setAssignOrderId(o.id)}>
                          Assign
                        </Button>
                      </div>
                    </Card>
                  ))}
                  {colOrders.length === 0 && (
                    <div className="p-6 text-center text-xs text-[var(--sf-text-muted)] border border-dashed border-[var(--sf-border)] rounded-2xl">
                      Empty
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : view === 'bay' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {['Bay 1', 'Bay 2', 'Bay 3', 'Bay 4'].map((bay) => {
            const bayOrders = activeOrders.filter((o) => o.bayNumber === bay);
            return (
              <Card key={bay} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-extrabold">{bay}</h2>
                  <Badge variant={bayOrders.length > 0 ? 'aqua' : 'default'}>
                    {bayOrders.length > 0 ? 'Occupied' : 'Open'}
                  </Badge>
                </div>
                {bayOrders.map((o) => (
                  <div
                    key={o.id}
                    className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] space-y-1"
                  >
                    <div className="font-mono font-bold text-sm">{o.plateFormatted}</div>
                    <div className="text-xs text-[var(--sf-text-muted)]">
                      {ORDER_STATUS_LABELS[o.status]}
                    </div>
                  </div>
                ))}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--sf-surface)] border-b border-[var(--sf-border)] text-xs uppercase text-[var(--sf-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border)]">
                {activeOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-mono text-xs">{o.orderNumber}</td>
                    <td className="px-4 py-3 font-mono font-bold">{o.plateFormatted}</td>
                    <td className="px-4 py-3">{o.customerName}</td>
                    <td className="px-4 py-3">
                      <Badge variant="aqua">{ORDER_STATUS_LABELS[o.status]}</Badge>
                    </td>
                    <td className="px-4 py-3 tabular-nums font-semibold">
                      {formatINRFromPaise(o.totalPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(assignOrderId)}
        onClose={() => setAssignOrderId(null)}
        title="Assign Staff (Least-Loaded Recommended)"
      >
        <div className="space-y-2.5">
          {(recommendList ?? []).map((emp, idx) => (
            <button
              key={emp.employeeId}
              type="button"
              onClick={() =>
                assignOrderId &&
                assignMutation.mutate({ orderId: assignOrderId, employeeId: emp.employeeId })
              }
              className="w-full p-3.5 rounded-xl border border-[var(--sf-border)] hover:border-[var(--sf-accent)] flex items-center justify-between text-left cursor-pointer"
            >
              <div>
                <div className="font-semibold text-sm flex items-center gap-2">
                  <span>{emp.fullName}</span>
                  {idx === 0 && <Badge variant="mint">Recommended</Badge>}
                </div>
                <div className="text-xs text-[var(--sf-text-muted)]">{emp.designation}</div>
              </div>
              <Badge>{emp.activeJobs} active</Badge>
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}
