import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  CUSTOMER_TRANSLATIONS,
  ORDER_STATUS,
  ORDER_STATUS_LABELS,
  formatINRFromPaise,
  type CustomerLang,
  type OrderStatus,
} from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, ErrorState } from '../../components/carwash/ui';
import { SparkleGleamIcon, WashTunnelIcon } from '../../components/carwash/CarWashIcons';
import { BubbleStreamProgress, SoapSkeleton } from '../../components/carwash/WashLoaders';

interface CustomerStatusData {
  orderNumber: string;
  status: OrderStatus;
  bayNumber: string | null;
  customerFirstName: string;
  preferredLanguage: 'en' | 'ml';
  totalVisits: number;
  plateFormatted: string;
  vehicleBrand: string;
  vehicleModel: string;
  packageName: string;
  totalPaise: number;
  paidPaise: number;
  duePaise: number;
  invoiceNumber: string | null;
  upiUri: string | null;
  business: {
    businessName: string;
    phone: string;
    whatsappNumber: string;
    googleReviewUrl: string | null;
  } | null;
  history: Array<{ newStatus: string; remarks: string | null; createdAt: string }>;
  feedbackSubmitted: boolean;
}

const ML_STATUS: Record<string, string> = {
  received: 'വാഹനം സ്വീകരിച്ചു',
  waiting: 'കാത്തിരിക്കുന്നു',
  washing_started: 'വാഷിംഗ് ആരംഭിച്ചു',
  exterior_cleaning: 'പുറം വൃത്തിയാക്കൽ',
  interior_cleaning: 'ഉൾഭാഗം വൃത്തിയാക്കൽ',
  washing_completed: 'വാഷിംഗ് പൂർത്തിയായി',
  quality_check: 'ഗുണനിലവാര പരിശോധന',
  ready_for_pickup: 'പിക്കപ്പിനായി തയ്യാറാണ്',
  delivered: 'കൈമാറി',
};

function progressForStatus(status: OrderStatus): number {
  const map: Record<string, number> = {
    received: 15,
    waiting: 25,
    washing_started: 45,
    exterior_cleaning: 55,
    interior_cleaning: 68,
    washing_completed: 78,
    quality_check: 88,
    ready_for_pickup: 96,
    delivered: 100,
  };
  return map[status] ?? 20;
}

export function CustomerStatusPage() {
  const { token } = useParams<{ token: string }>();
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [lang, setLang] = useState<CustomerLang>('en');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [googleUrl, setGoogleUrl] = useState<string | null>(null);
  const [tipSentPaise, setTipSentPaise] = useState<number | null>(null);
  const [rainCoupon, setRainCoupon] = useState<string | null>(null);

  const { data: ecoMetrics } = useQuery({
    queryKey: ['public-cx-eco'],
    queryFn: () =>
      apiRequest<{ available: boolean; litresSaved: number; label: string }>('/api/public/cx/eco'),
  });

  const { data: valetInfo } = useQuery({
    queryKey: ['public-cx-valet', token],
    queryFn: () =>
      apiRequest<{
        trip: {
          id: string;
          tripType: string;
          driverName: string;
          handoverOtp: string;
          status: string;
        } | null;
      }>(`/api/public/cx/valet/${token}`),
    enabled: Boolean(token),
  });

  const { data: loungeInfo } = useQuery({
    queryKey: ['public-cx-lounge'],
    queryFn: () =>
      apiRequest<{ wifiSsid: string; wifiGuestPass: string; amenities: string[] }>(
        '/api/public/cx/lounge',
      ),
  });

  const tipMutation = useMutation({
    mutationFn: (amountPaise: number) =>
      apiRequest('/api/public/cx/tip', {
        method: 'POST',
        body: JSON.stringify({ statusToken: token, amountPaise }),
      }),
    onSuccess: (_res, amountPaise) => {
      setTipSentPaise(amountPaise);
      pushToast({ title: `Thank you! Tip of ${formatINRFromPaise(amountPaise)} sent to crew.` });
    },
  });

  const rainMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ couponCode: string }>('/api/public/cx/rain-guarantee', {
        method: 'POST',
        body: JSON.stringify({ statusToken: token, weatherCondition: 'Rain' }),
      }),
    onSuccess: (res) => {
      setRainCoupon(res.couponCode);
      pushToast({ title: `48h Rain Guarantee Activated: ${res.couponCode}` });
    },
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['customer-status', token],
    queryFn: () => apiRequest<CustomerStatusData>(`/api/public/status/${token}`),
    refetchInterval: 15_000,
  });

  const { data: garage } = useQuery({
    queryKey: ['public-garage', token],
    queryFn: () =>
      apiRequest<{
        vehicles: Array<{
          id: string;
          plateFormatted: string;
          brand: string;
          model: string;
          careProfile: {
            paintType: string;
            restrictions: string[];
            standingInstructions: string | null;
          } | null;
        }>;
      }>(`/api/public/status/${token}/garage`),
    enabled: Boolean(token),
  });

  const rebookGarageMutation = useMutation({
    mutationFn: (vehicleId: string) =>
      apiRequest(`/api/public/status/${token}/garage/${vehicleId}/rebook`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => {
      pushToast({ title: 'Rebooking requested with your usual package!', variant: 'success' });
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ routedToGoogle: boolean; googleReviewUrl: string | null }>(
        `/api/public/status/${token}/feedback`,
        {
          method: 'POST',
          body: JSON.stringify({ overallRating: rating, comment }),
        },
      ),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['customer-status', token] });
      if (res.routedToGoogle && res.googleReviewUrl) {
        setGoogleUrl(res.googleReviewUrl);
      }
      pushToast({
        title: lang === 'ml' ? 'പ്രതികരണത്തിന് നന്ദി!' : 'Thank you for your feedback!',
      });
    },
  });

  const handleFeedback = (e: FormEvent) => {
    e.preventDefault();
    feedbackMutation.mutate();
  };

  if (isLoading) {
    return (
      <div className="min-h-screen p-4 max-w-lg mx-auto space-y-4">
        <SoapSkeleton className="h-40 rounded-3xl" />
        <SoapSkeleton className="h-32 rounded-3xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="min-h-screen p-4 flex items-center justify-center">
        <ErrorState message="Status link is invalid or expired." onRetry={() => refetch()} />
      </div>
    );
  }

  const isReady = data.status === ORDER_STATUS.READY_FOR_PICKUP;
  const statusText =
    lang === 'ml'
      ? ML_STATUS[data.status] ?? ORDER_STATUS_LABELS[data.status]
      : ORDER_STATUS_LABELS[data.status];

  return (
    <div className="min-h-screen bg-[var(--sf-surface)] py-6 px-4">
      <div className="max-w-lg mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <WashTunnelIcon size={22} className="text-[var(--sf-accent)]" />
            <span className="font-extrabold text-sm">
              {data.business?.businessName ?? 'SudsFlow Studio'}
            </span>
          </div>
          <div className="flex gap-1">
            {(['en', 'ml', 'hi', 'ta'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`px-2 py-1 rounded-lg text-xs font-bold uppercase border cursor-pointer ${
                  lang === code
                    ? 'bg-[var(--sf-accent)] text-slate-950 border-[var(--sf-accent)]'
                    : 'border-[var(--sf-border)] text-[var(--sf-text-muted)]'
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>

        <Card className="space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-[var(--sf-text-muted)]">
                {lang === 'ml'
                  ? `നമസ്കാരം ${data.customerFirstName}`
                  : `Hello ${data.customerFirstName}`}
              </p>
              <h1 className="font-mono text-2xl font-extrabold">{data.plateFormatted}</h1>
              <p className="text-xs text-[var(--sf-text-muted)]">
                {data.vehicleBrand} {data.vehicleModel} · {data.packageName}
              </p>
            </div>
            <Badge variant={isReady ? 'mint' : 'aqua'}>{statusText}</Badge>
          </div>

          <motion.div
            animate={isReady ? { scale: [1, 1.02, 1] } : undefined}
            transition={{ duration: 1.8, repeat: Infinity }}
            className="p-4 rounded-2xl bg-[#061A2E] text-white flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <SparkleGleamIcon size={26} className="text-cyan-300" />
              <div>
                <div className="font-bold text-sm">{statusText}</div>
                <div className="text-xs text-cyan-200/70">
                  {data.bayNumber ?? 'Studio Bay'} · {data.orderNumber}
                </div>
              </div>
            </div>
            <span className="font-mono text-lg font-extrabold text-cyan-300">
              {progressForStatus(data.status)}%
            </span>
          </motion.div>

          <BubbleStreamProgress progress={progressForStatus(data.status)} />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--sf-text-muted)]">
            <span>{CUSTOMER_TRANSLATIONS[lang].liveProgress}</span>
            {ecoMetrics?.available && (
              <Badge variant="mint">Eco Saved: {ecoMetrics.litresSaved}L</Badge>
            )}
          </div>
        </Card>

        {valetInfo?.trip && (
          <Card className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm">Valet {valetInfo.trip.tripType}</h2>
              <Badge variant="aqua">{valetInfo.trip.status}</Badge>
            </div>
            <p className="text-xs text-[var(--sf-text-muted)]">
              Driver: <strong>{valetInfo.trip.driverName}</strong> · Handover OTP:{' '}
              <strong className="font-mono text-sm text-[var(--sf-accent)]">
                {valetInfo.trip.handoverOtp}
              </strong>
            </p>
          </Card>
        )}

        {/* Tip Crew & 48h Rain Guarantee */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm">{CUSTOMER_TRANSLATIONS[lang].tipCrew}</h2>
            {tipSentPaise && <Badge variant="mint">Tipped {formatINRFromPaise(tipSentPaise)}</Badge>}
          </div>
          {!tipSentPaise && (
            <div className="grid grid-cols-3 gap-2">
              {[5000, 10000, 20000].map((amt) => (
                <Button
                  key={amt}
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={tipMutation.isPending}
                  onClick={() => tipMutation.mutate(amt)}
                >
                  {formatINRFromPaise(amt)}
                </Button>
              ))}
            </div>
          )}
          <div className="pt-2 border-t border-[var(--sf-border)] flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--sf-text-muted)]">
              48h Rain Guarantee: Free rinse if it rains
            </span>
            {rainCoupon ? (
              <Badge variant="gold">{rainCoupon}</Badge>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={rainMutation.isPending}
                onClick={() => rainMutation.mutate()}
              >
                Claim Rain Rinse
              </Button>
            )}
          </div>
        </Card>

        {loungeInfo && (
          <Card className="text-xs text-[var(--sf-text-muted)] flex flex-wrap items-center justify-between gap-2">
            <span>
              Lounge Wi-Fi: <strong className="text-[var(--sf-text)]">{loungeInfo.wifiSsid}</strong>
            </span>
            <span className="font-mono">Pass: {loungeInfo.wifiGuestPass}</span>
          </Card>
        )}

        {/* Bill & UPI Payment */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm">
              {lang === 'ml' ? 'ബിൽ & പേയ്‌മെന്റ്' : 'Bill & Payment'}
            </h2>
            {data.invoiceNumber && <Badge>{data.invoiceNumber}</Badge>}
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-[var(--sf-text-muted)]">Total</span>
            <span className="font-bold tabular-nums">{formatINRFromPaise(data.totalPaise)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-[var(--sf-text-muted)]">Balance Due</span>
            <span className="font-extrabold tabular-nums text-[var(--sf-accent)]">
              {formatINRFromPaise(data.duePaise)}
            </span>
          </div>
          {data.upiUri && data.duePaise > 0 && (
            <a href={data.upiUri} className="block pt-1">
              <Button className="w-full" variant="gold">
                {lang === 'ml'
                  ? `UPI വഴി ${formatINRFromPaise(data.duePaise)} അടയ്ക്കുക`
                  : `Pay ${formatINRFromPaise(data.duePaise)} via UPI`}
              </Button>
            </a>
          )}
        </Card>

        {/* Feedback & Google Review Routing */}
        {!data.feedbackSubmitted ? (
          <Card>
            <form onSubmit={handleFeedback} className="space-y-3">
              <h2 className="font-bold text-sm">
                {lang === 'ml' ? 'നിങ്ങളുടെ അനുഭവം എങ്ങനെയുണ്ടായിരുന്നു?' : 'Rate Your Wash'}
              </h2>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className={`flex-1 min-h-[48px] rounded-xl border text-lg cursor-pointer ${
                      star <= rating
                        ? 'bg-amber-400/20 border-amber-400 text-amber-500'
                        : 'border-[var(--sf-border)]'
                    }`}
                  >
                    ★
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={lang === 'ml' ? 'അഭിപ്രായം രേഖപ്പെടുത്തുക...' : 'Share quick feedback...'}
                className="w-full p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] text-sm"
              />
              <Button type="submit" size="sm" loading={feedbackMutation.isPending} className="w-full">
                Submit Feedback
              </Button>
            </form>
          </Card>
        ) : (
          <Card className="text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--sf-mint)]">
              ✓ Feedback received. Thank you!
            </p>
            {googleUrl && (
              <a href={googleUrl} target="_blank" rel="noreferrer">
                <Button size="sm" variant="gold">
                  Share on Google Reviews →
                </Button>
              </a>
            )}
          </Card>
        )}

        {data.business?.phone && (
          <div className="flex gap-3">
            <a href={`tel:${data.business.phone}`} className="flex-1">
              <Button variant="secondary" className="w-full">
                Call Studio
              </Button>
            </a>
          </div>
        )}

        {garage && garage.vehicles.length > 0 && (
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm">My Garage &amp; Care Preferences</h2>
              <Badge variant="aqua">{garage.vehicles.length} vehicle(s)</Badge>
            </div>
            <div className="space-y-2">
              {garage.vehicles.map((v) => (
                <div
                  key={v.id}
                  className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-mono font-bold text-sm">{v.plateFormatted}</div>
                    <div className="text-xs text-[var(--sf-text-muted)]">
                      {v.brand} {v.model}
                      {v.careProfile?.paintType && v.careProfile.paintType !== 'standard'
                        ? ` · ${v.careProfile.paintType.replace('_', ' ')}`
                        : ''}
                    </div>
                    {v.careProfile?.standingInstructions && (
                      <div className="text-xs text-[var(--sf-accent)] mt-0.5">
                        {v.careProfile.standingInstructions}
                      </div>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={rebookGarageMutation.isPending}
                    onClick={() => rebookGarageMutation.mutate(v.id)}
                  >
                    Rebook Usual
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
