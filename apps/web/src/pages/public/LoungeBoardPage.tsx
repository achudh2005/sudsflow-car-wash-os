import { useQuery } from '@tanstack/react-query';
import { ORDER_STATUS, ORDER_STATUS_LABELS, type OrderStatus } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { Badge, Card } from '../../components/carwash/ui';
import { WashTunnelIcon } from '../../components/carwash/CarWashIcons';

interface LoungeOrder {
  id: string;
  plateFormatted: string;
  bayNumber: string | null;
  status: OrderStatus;
  packageName: string;
}

export function LoungeBoardPage() {
  const { data } = useQuery({
    queryKey: ['lounge-orders'],
    queryFn: () => apiRequest<LoungeOrder[]>('/api/orders'),
    refetchInterval: 10_000,
  });

  const active = (data ?? []).filter(
    (o) => o.status !== ORDER_STATUS.DELIVERED && o.status !== ORDER_STATUS.CANCELLED,
  );
  const ready = active.filter((o) => o.status === ORDER_STATUS.READY_FOR_PICKUP);
  const inBay = active.filter((o) => o.status !== ORDER_STATUS.READY_FOR_PICKUP);

  return (
    <div className="min-h-screen bg-[#04101D] text-white p-6 sm:p-10 space-y-8">
      <header className="flex items-center justify-between border-b border-cyan-500/20 pb-5">
        <div className="flex items-center gap-3">
          <WashTunnelIcon size={32} className="text-cyan-400" />
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Waiting Lounge Live Board
            </h1>
            <p className="text-xs text-cyan-200/70">Auto-refreshes every 10 seconds</p>
          </div>
        </div>
        <Badge variant="mint">● Live Studio</Badge>
      </header>

      <div className="grid lg:grid-cols-2 gap-8">
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-cyan-300 uppercase tracking-wider">
            In Wash Bays ({inBay.length})
          </h2>
          <div className="grid gap-3">
            {inBay.slice(0, 8).map((o) => (
              <Card key={o.id} className="bg-[#0B1C2E] border-cyan-500/20 flex items-center justify-between">
                <div>
                  <div className="font-mono text-2xl font-extrabold">{o.plateFormatted}</div>
                  <div className="text-xs text-cyan-200/70">{o.bayNumber ?? 'Bay'} · {o.packageName}</div>
                </div>
                <Badge variant="aqua">{ORDER_STATUS_LABELS[o.status]}</Badge>
              </Card>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-bold text-teal-300 uppercase tracking-wider">
            Ready for Pickup ({ready.length})
          </h2>
          <div className="grid gap-3">
            {ready.slice(0, 8).map((o) => (
              <Card key={o.id} className="bg-teal-950/60 border-teal-400/40 flex items-center justify-between">
                <div>
                  <div className="font-mono text-2xl font-extrabold text-teal-200">
                    {o.plateFormatted}
                  </div>
                  <div className="text-xs text-teal-200/70">{o.packageName}</div>
                </div>
                <Badge variant="mint">✓ Ready</Badge>
              </Card>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
