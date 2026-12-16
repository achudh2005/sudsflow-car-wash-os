import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ORDER_STATUS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TRANSITIONS,
  formatINRFromPaise,
  simulateQueueDrain,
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

const KANBAN_COLUMNS: Array<{ title: string; targetStatus: OrderStatus; statuses: OrderStatus[] }> = [
  {
    title: 'Received & Waiting',
    targetStatus: ORDER_STATUS.WAITING,
    statuses: [ORDER_STATUS.RECEIVED, ORDER_STATUS.WAITING],
  },
  {
    title: 'Washing Bays',
    targetStatus: ORDER_STATUS.WASHING_STARTED,
    statuses: [
      ORDER_STATUS.WASHING_STARTED,
      ORDER_STATUS.EXTERIOR_CLEANING,
      ORDER_STATUS.INTERIOR_CLEANING,
      ORDER_STATUS.WASHING_COMPLETED,
    ],
  },
  {
    title: 'Quality Check',
    targetStatus: ORDER_STATUS.QUALITY_CHECK,
    statuses: [ORDER_STATUS.QUALITY_CHECK],
  },
  {
    title: 'Ready for Pickup',
    targetStatus: ORDER_STATUS.READY_FOR_PICKUP,
    statuses: [ORDER_STATUS.READY_FOR_PICKUP],
  },
];

export function OwnerOrdersBoardPage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const { isOnline } = useRealtimeSync();

  const [view, setView] = useState<'kanban' | 'bay' | 'list'>('kanban');
  const [search, setSearch] = useState('');
  const [assignOrderId, setAssignOrderId] = useState<string | null>(null);
  const [actionOrder, setActionOrder] = useState<BoardOrder | null>(null);
  const [draggedOrderId, setDraggedOrderId] = useState<string | null>(null);
  const [extraBoostPct, setExtraBoostPct] = useState(20);

  const { data: optimalBay } = useQuery({
    queryKey: ['optimal-bay'],
    queryFn: () =>
      apiRequest<{ recommendedBay: string | null }>('/api/ops-pro/optimal-bay'),
  });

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

  const statusMutation = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: OrderStatus }) =>
      apiRequest(`/api/orders/${orderId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      pushToast({ title: `Moved to ${ORDER_STATUS_LABELS[vars.status]}` });
      setActionOrder(null);
    },
    onError: (err: Error) => {
      pushToast({ title: 'Transition blocked', description: err.message });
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

      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--sf-surface)] border border-[var(--sf-border)] text-xs">
        <div>
          <span className="text-[var(--sf-text-muted)]">Optimal Next Bay: </span>
          <strong className="text-[var(--sf-accent)]">
            {optimalBay?.recommendedBay ?? 'Bay 1'}
          </strong>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[var(--sf-text-muted)]">Bottleneck Simulator (+{extraBoostPct}% crew):</span>
          <input
            type="range"
            min={0}
            max={60}
            step={10}
            value={extraBoostPct}
            onChange={(e) => setExtraBoostPct(Number(e.target.value))}
          />
          <strong className="tabular-nums text-[var(--sf-mint)]">
            ~
            {
              simulateQueueDrain({
                queueLength: activeOrders.length,
                activeBays: 3,
                avgMinutesPerCar: 35,
                extraStaffBoostPct: extraBoostPct,
              }).totalDrainMinutes
            }{' '}
            min to drain
          </strong>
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
              <div
                key={col.title}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedOrderId) {
                    statusMutation.mutate({ orderId: draggedOrderId, status: col.targetStatus });
                    setDraggedOrderId(null);
                  }
                }}
                className="space-y-3 rounded-2xl p-1 transition-colors"
              >
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-sm font-bold">{col.title}</h2>
                  <Badge>{colOrders.length}</Badge>
                </div>
                <div className="space-y-2.5">
                  {colOrders.map((o) => (
                    <div
                      key={o.id}
                      draggable
                      onDragStart={() => setDraggedOrderId(o.id)}
                      onDragEnd={() => setDraggedOrderId(null)}
                      className="cursor-grab active:cursor-grabbing"
                    >
                      <Card className="p-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-sm">{o.plateFormatted}</span>
                          {o.bayNumber && <Badge variant="aqua">{o.bayNumber}</Badge>}
                        </div>
                        <p className="text-xs text-[var(--sf-text-muted)]">
                          {o.packageName} · {o.customerName}
                        </p>
                        <div className="flex items-center justify-between pt-1 gap-2">
                          <span className="text-xs font-bold tabular-nums">
                            {formatINRFromPaise(o.totalPaise)}
                          </span>
                          <div className="flex gap-1.5">
                            <Button size="sm" variant="ghost" onClick={() => setActionOrder(o)}>
                              Move
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => setAssignOrderId(o.id)}>
                              Assign
                            </Button>
                          </div>
                        </div>
                      </Card>
                    </div>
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
        open={Boolean(actionOrder)}
        onClose={() => setActionOrder(null)}
        title={actionOrder ? `Update ${actionOrder.plateFormatted}` : 'Update Order'}
      >
        {actionOrder && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--sf-text-muted)]">
              Current stage: <strong>{ORDER_STATUS_LABELS[actionOrder.status]}</strong>
            </p>
            <div className="grid gap-2">
              {ORDER_STATUS_TRANSITIONS[actionOrder.status].map((nextStatus) => (
                <Button
                  key={nextStatus}
                  variant={nextStatus === ORDER_STATUS.READY_FOR_PICKUP ? 'gold' : 'secondary'}
                  loading={statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate({ orderId: actionOrder.id, status: nextStatus })
                  }
                  className="justify-start"
                >
                  Move to {ORDER_STATUS_LABELS[nextStatus]}
                </Button>
              ))}
            </div>
          </div>
        )}
      </Modal>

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
