import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { Badge, Button, Card, Input, PlateInput } from '../../components/carwash/ui';
import { WashTunnelIcon } from '../../components/carwash/CarWashIcons';

interface QueuePositionResponse {
  token: {
    id: string;
    tokenNumber: string;
    plateFormatted: string;
    status: string;
    bayNumber: string | null;
  };
  position: number;
  aheadCount: number;
  estimatedWaitMinutes: number;
}

export function VirtualQueuePage() {
  const [plateNumber, setPlateNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [tokenId, setTokenId] = useState<string | null>(null);

  const joinMutation = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      return apiRequest<QueuePositionResponse>('/api/public/queue/join', {
        method: 'POST',
        body: JSON.stringify({ plateNumber, phone }),
      });
    },
    onSuccess: (res) => {
      setTokenId(res.token.id);
    },
  });

  const { data: livePos } = useQuery({
    queryKey: ['virtual-queue-token', tokenId],
    queryFn: () => apiRequest<QueuePositionResponse>(`/api/public/queue/token/${tokenId}`),
    enabled: Boolean(tokenId),
    refetchInterval: 10_000,
  });

  return (
    <div className="min-h-screen bg-[var(--sf-bg)] px-4 py-8">
      <div className="max-w-md mx-auto space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--sf-aqua-glow)] text-[var(--sf-accent)] flex items-center justify-center">
            <WashTunnelIcon size={28} />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Virtual Wash Queue</h1>
          <p className="text-xs text-[var(--sf-text-muted)]">
            Join from your car or lounge and get notified when your bay is ready.
          </p>
        </div>

        {!livePos ? (
          <Card>
            <form onSubmit={(e) => joinMutation.mutate(e)} className="space-y-4">
              <PlateInput
                label="Vehicle Number"
                value={plateNumber}
                onChangeValue={setPlateNumber}
              />
              <Input
                label="WhatsApp / Mobile Number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9847000001"
                required
              />
              <Button type="submit" size="staff" loading={joinMutation.isPending} className="w-full">
                Get My Queue Token
              </Button>
            </form>
          </Card>
        ) : (
          <Card className="text-center space-y-4">
            <Badge variant={livePos.token.status === 'called' ? 'mint' : 'aqua'}>
              {livePos.token.status === 'called'
                ? `Your Turn — Proceed to ${livePos.token.bayNumber ?? 'Bay 1'}`
                : `${livePos.aheadCount} car(s) ahead`}
            </Badge>
            <div className="text-5xl font-black tracking-tight font-mono text-[var(--sf-accent)]">
              {livePos.token.tokenNumber}
            </div>
            <div className="text-sm font-mono font-bold">{livePos.token.plateFormatted}</div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]">
                <div className="text-[11px] text-[var(--sf-text-muted)]">Position</div>
                <div className="text-xl font-extrabold tabular-nums">
                  {livePos.position > 0 ? `#${livePos.position}` : 'Now'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]">
                <div className="text-[11px] text-[var(--sf-text-muted)]">Est. Wait</div>
                <div className="text-xl font-extrabold tabular-nums">
                  ~{livePos.estimatedWaitMinutes}m
                </div>
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
