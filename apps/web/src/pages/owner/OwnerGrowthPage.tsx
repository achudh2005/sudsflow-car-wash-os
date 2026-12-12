import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_FEATURE_FLAGS,
  formatDateIST,
  formatINRFromPaise,
  type FeatureFlags,
} from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, Input, Modal } from '../../components/carwash/ui';

interface SegmentsData {
  totalCustomers: number;
  segments: { new: number; regular: number; vip: number; overdue_21d: number; lost_60d: number };
  suggestedAction: string;
}

interface CouponRow {
  id: string;
  code: string;
  discountType: string;
  discountValue: number;
  usedCount: number;
  expiresAt: string;
}

interface LoyaltyRow {
  account: { id: string; tier: string; pointsBalance: number; washCredits: number; lifetimeWashes: number };
  customerName: string;
}

export function OwnerGrowthPage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [couponOpen, setCouponOpen] = useState(false);
  const [code, setCode] = useState('');
  const [discountValue, setDiscountValue] = useState('15');

  const { data: featureFlags } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: () => apiRequest<FeatureFlags>('/api/settings/features'),
  });
  const flashEnabled = (featureFlags ?? DEFAULT_FEATURE_FLAGS).flashAutopilot;

  const { data: flashDash } = useQuery({
    queryKey: ['flash-autopilot'],
    queryFn: () =>
      apiRequest<{
        utilisation: { activeOrders: number; availableBays: number; utilisationPct: number };
        totals: {
          messagesSent: number;
          redemptions: number;
          incrementalRevenuePaise: number;
          discountCostPaise: number;
        };
        campaigns: Array<{
          id: string;
          status: string;
          discountPercent: number;
          messagesSent: number;
          utilisationPct: number;
        }>;
      }>('/api/growth/flash-autopilot'),
    enabled: flashEnabled,
  });

  const proposeFlashMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ quietWindowDetected: boolean }>('/api/growth/flash-autopilot/propose', {
        method: 'POST',
        body: JSON.stringify({ autopilot: false, discountPercent: 15 }),
      }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['flash-autopilot'] });
      pushToast({
        title: res.quietWindowDetected ? 'Flash offer proposed' : 'Bays are busy — no quiet offer needed',
        variant: 'default',
      });
    },
  });

  const approveFlashMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ dispatchedCount: number }>(`/api/growth/flash-autopilot/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['flash-autopilot'] });
      pushToast({ title: `Sent to ${res.dispatchedCount} opted-in customer(s)`, variant: 'success' });
    },
  });

  const { data: seg } = useQuery({
    queryKey: ['growth-segments'],
    queryFn: () => apiRequest<SegmentsData>('/api/growth/segments'),
  });

  const { data: coupons } = useQuery({
    queryKey: ['growth-coupons'],
    queryFn: () => apiRequest<CouponRow[]>('/api/growth/coupons'),
  });

  const { data: loyalty } = useQuery({
    queryKey: ['growth-loyalty'],
    queryFn: () => apiRequest<LoyaltyRow[]>('/api/growth/loyalty'),
  });

  const createCoupon = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      return apiRequest('/api/growth/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code,
          discountType: 'percentage',
          discountValue: Number(discountValue),
          minBillPaise: 30000,
          maxUsesPerCustomer: 1,
          expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(),
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['growth-coupons'] });
      pushToast({ title: 'Coupon created' });
      setCouponOpen(false);
      setCode('');
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Badge variant="gold">CRM Segments · Loyalty · Coupons</Badge>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1.5">Growth &amp; Loyalty</h1>
        </div>
        <Button onClick={() => setCouponOpen(true)}>+ Create Coupon</Button>
      </div>

      {seg && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm">Customer Segments ({seg.totalCustomers})</h2>
            <Badge variant="aqua">{seg.suggestedAction}</Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            {[
              ['New', seg.segments.new],
              ['Regular', seg.segments.regular],
              ['VIP', seg.segments.vip],
              ['Overdue 21d+', seg.segments.overdue_21d],
              ['Lost 60d+', seg.segments.lost_60d],
            ].map(([label, val]) => (
              <div key={String(label)} className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]">
                <div className="text-xs text-[var(--sf-text-muted)]">{label}</div>
                <div className="text-2xl font-extrabold tabular-nums mt-1">{val}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="space-y-3">
          <h2 className="font-bold text-sm">Active Coupons</h2>
          <div className="divide-y divide-[var(--sf-border)]">
            {(coupons ?? []).map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-bold text-sm">{c.code}</span>
                  <span className="ml-2 text-[var(--sf-text-muted)]">
                    {c.discountType === 'percentage' ? `${c.discountValue}% off` : formatINRFromPaise(c.discountValue)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span>{c.usedCount} used</span>
                  <span className="text-[var(--sf-text-muted)]">Exp {formatDateIST(c.expiresAt)}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-bold text-sm">Loyalty Leaderboard (6 Washes = 1 Free)</h2>
          <div className="divide-y divide-[var(--sf-border)]">
            {(loyalty ?? []).slice(0, 8).map((l) => (
              <div key={l.account.id} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold">{l.customerName}</span>
                <div className="flex items-center gap-2">
                  <Badge variant="gold">{l.account.tier.toUpperCase()}</Badge>
                  <span>{l.account.lifetimeWashes} washes · {l.account.pointsBalance} pts</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Modal open={couponOpen} onClose={() => setCouponOpen(false)} title="Create Promo Coupon">
        <form onSubmit={(e) => createCoupon.mutate(e)} className="space-y-4">
          <Input label="Coupon Code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="VISHU15" required />
          <Input label="Discount (%)" type="number" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} required />
          <Button type="submit" loading={createCoupon.isPending} className="w-full">Save Coupon</Button>
        </form>
      </Modal>

      {flashEnabled && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-sm">Flash Offer Autopilot (Quiet Hours)</h2>
              <p className="text-xs text-[var(--sf-text-muted)]">
                Live Bay Utilisation: {flashDash?.utilisation.utilisationPct ?? 0}% · Sent:{' '}
                {flashDash?.totals.messagesSent ?? 0} · Revenue:{' '}
                {formatINRFromPaise(flashDash?.totals.incrementalRevenuePaise ?? 0)}
              </p>
            </div>
            <Button
              size="sm"
              loading={proposeFlashMutation.isPending}
              onClick={() => proposeFlashMutation.mutate()}
            >
              Detect Quiet Window &amp; Propose
            </Button>
          </div>
          {(flashDash?.campaigns ?? []).length > 0 && (
            <div className="divide-y divide-[var(--sf-border)]">
              {flashDash!.campaigns.slice(0, 6).map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between text-xs">
                  <span>
                    {c.discountPercent}% OFF ({c.utilisationPct}% util) · {c.messagesSent} sent
                  </span>
                  {c.status === 'proposed' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => approveFlashMutation.mutate(c.id)}
                    >
                      Approve &amp; Send
                    </Button>
                  ) : (
                    <Badge variant={c.status === 'sent' ? 'mint' : 'default'}>{c.status}</Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
