import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORDER_STATUS, ORDER_STATUS_LABELS, type OrderStatus } from '@sudsflow/shared';
import { apiRequest, ApiClientError } from '../../lib/api';
import { enqueueOutboxEvent } from '../../lib/outbox';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, EmptyState, ErrorState, Input } from '../../components/carwash/ui';
import { ReadyForPickupButton } from '../../components/carwash/ReadyForPickupButton';
import { SoapSkeleton } from '../../components/carwash/WashLoaders';

interface OrderRow {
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
}

const NEXT_STEP: Partial<Record<OrderStatus, { next: OrderStatus; label: string }>> = {
  received: { next: ORDER_STATUS.WASHING_STARTED, label: 'Start Wash' },
  waiting: { next: ORDER_STATUS.WASHING_STARTED, label: 'Start Wash' },
  washing_started: { next: ORDER_STATUS.WASHING_COMPLETED, label: 'Complete Wash' },
  exterior_cleaning: { next: ORDER_STATUS.WASHING_COMPLETED, label: 'Complete Wash' },
  interior_cleaning: { next: ORDER_STATUS.WASHING_COMPLETED, label: 'Complete Wash' },
  washing_completed: { next: ORDER_STATUS.QUALITY_CHECK, label: 'Send to QC' },
};

export function StaffQueuePage({ mineOnly = false }: { mineOnly?: boolean }) {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['orders', mineOnly ? 'mine' : 'all', search],
    queryFn: () =>
      apiRequest<OrderRow[]>(
        `/api/orders?${mineOnly ? 'mine=true&' : ''}${search ? `search=${encodeURIComponent(search)}` : ''}`,
      ),
  });

  const advanceMutation = useMutation({
    mutationFn: async ({ orderId, status }: { orderId: string; status: OrderStatus }) => {
      if (!navigator.onLine) {
        await enqueueOutboxEvent({
          idempotencyKey: `status-${orderId}-${status}-${Date.now()}`,
          eventType: 'order:status_update',
          payload: { orderId, status },
          clientTimestamp: new Date().toISOString(),
        });
        return { offline: true };
      }
      await apiRequest(`/api/orders/${orderId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      return { offline: false };
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      pushToast({
        title: res.offline ? 'Queued in Offline Outbox' : 'Status Updated',
      });
    },
    onError: (err) => {
      pushToast({
        title: 'Cannot advance status',
        description: err instanceof ApiClientError ? err.message : 'Check workflow step',
      });
    },
  });

  const deliverMutation = useMutation({
    mutationFn: (orderId: string) =>
      apiRequest(`/api/orders/${orderId}/deliver`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      pushToast({ title: 'Vehicle Delivered!', description: 'Customer visit count updated.' });
    },
  });

  const activeOrders = (data ?? []).filter((o) => o.status !== ORDER_STATUS.DELIVERED);

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">
          {mineOnly ? 'My Assigned Jobs' : 'Vehicle Queue'}
        </h1>
        <Link to="/staff/register">
          <Button size="sm">+ Check-In</Button>
        </Link>
      </div>

      <Input
        placeholder="Search plate (KL 05...), order #, or customer..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {isLoading ? (
        <div className="space-y-3">
          <SoapSkeleton className="h-28 rounded-2xl" />
          <SoapSkeleton className="h-28 rounded-2xl" />
        </div>
      ) : isError ? (
        <ErrorState message="Could not load vehicle queue." onRetry={() => refetch()} />
      ) : activeOrders.length === 0 ? (
        <EmptyState
          title="No active vehicles in queue"
          description="No cars in the bay yet. Perfect time for a coffee."
          action={
            <Link to="/staff/register">
              <Button size="sm">Register Vehicle</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {activeOrders.map((order) => {
            const step = NEXT_STEP[order.status];
            return (
              <Card key={order.id} className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-extrabold text-lg">
                        {order.plateFormatted}
                      </span>
                      {order.bayNumber && <Badge>{order.bayNumber}</Badge>}
                    </div>
                    <p className="text-xs text-[var(--sf-text-muted)]">
                      {order.vehicleBrand} {order.vehicleModel} · {order.packageName} ·{' '}
                      {order.customerName}
                    </p>
                  </div>
                  <Badge
                    variant={
                      order.status === ORDER_STATUS.READY_FOR_PICKUP
                        ? 'mint'
                        : order.status === ORDER_STATUS.QUALITY_CHECK
                          ? 'gold'
                          : 'aqua'
                    }
                  >
                    {ORDER_STATUS_LABELS[order.status]}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-2">
                  {step && (
                    <Button
                      size="staff"
                      onClick={() => advanceMutation.mutate({ orderId: order.id, status: step.next })}
                      className="flex-1"
                    >
                      {step.label}
                    </Button>
                  )}
                  {order.status === ORDER_STATUS.QUALITY_CHECK && (
                    <Link to={`/staff/qc?orderId=${order.id}`} className="flex-1">
                      <Button size="staff" variant="gold" className="w-full">
                        Run QC Checklist
                      </Button>
                    </Link>
                  )}
                  {order.status === ORDER_STATUS.READY_FOR_PICKUP && (
                    <>
                      <ReadyForPickupButton
                        orderId={order.id}
                        plateFormatted={order.plateFormatted}
                      />
                      <Button
                        size="staff"
                        variant="secondary"
                        onClick={() => deliverMutation.mutate(order.id)}
                        className="flex-1"
                      >
                        Record Delivery
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
