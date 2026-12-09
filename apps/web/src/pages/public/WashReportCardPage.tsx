import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { shareOrDownloadTextFile } from '../../lib/native';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card } from '../../components/carwash/ui';
import { SparkleGleamIcon, VehicleSilhouette, WashTunnelIcon } from '../../components/carwash/CarWashIcons';
import { SoapSkeleton } from '../../components/carwash/WashLoaders';
import type { VehicleCategory } from '@sudsflow/shared';

interface ReportCardPayload {
  orderNumber: string;
  customerFirstName: string;
  preferredLanguage: 'en' | 'ml';
  washCount: number;
  maskedPlate: string;
  vehicle: { brand: string; model: string; category: VehicleCategory };
  packageName: string;
  includedServices: string[];
  durationMinutes: number;
  qualityCheck: {
    passed: boolean;
    items: Array<{ itemId: string; label: string; ok: boolean }>;
    notes?: string | null;
  } | null;
  photos: Array<{ id: string; stage: string; url: string; caption?: string | null }>;
  studioName: string;
  googleReviewUrl: string | null;
}

export function WashReportCardPage() {
  const { token } = useParams<{ token: string }>();
  const pushToast = useToastStore((s) => s.push);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['wash-report-card', token],
    queryFn: () => apiRequest<ReportCardPayload>(`/api/public/report-card/${token}`),
    enabled: Boolean(token),
    retry: false,
  });

  const handleShare = async () => {
    if (!data) return;
    const summary = `${data.studioName} — Wash Report Card\nOrder: ${data.orderNumber}\nVehicle: ${data.maskedPlate} (${data.vehicle.brand} ${data.vehicle.model})\nPackage: ${data.packageName}\nWash #${data.washCount} completed in ${data.durationMinutes} min.`;
    await shareOrDownloadTextFile({
      filename: `${data.orderNumber}-report-card.txt`,
      content: summary,
      mimeType: 'text/plain',
      title: `${data.studioName} Wash Report Card`,
    });
    pushToast({ title: 'Report card ready to share' });
  };

  if (isLoading) {
    return (
      <main className="min-h-screen p-4 max-w-md mx-auto flex items-center">
        <SoapSkeleton className="w-full h-96 rounded-3xl" />
      </main>
    );
  }

  if (isError || !data) {
    return (
      <main className="min-h-screen p-4 max-w-md mx-auto flex items-center justify-center">
        <Card className="w-full text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--sf-gold)]/15 text-[var(--sf-gold)] flex items-center justify-center">
            <WashTunnelIcon size={24} />
          </div>
          <Badge variant="gold">Link Unavailable</Badge>
          <h1 className="text-xl font-bold">Report Card Expired or Not Found</h1>
          <p className="text-sm text-[var(--sf-text-muted)]">
            {error instanceof Error ? error.message : 'This Digital Wash Report Card link is no longer active.'}
          </p>
          <Link to="/">
            <Button>Visit Studio</Button>
          </Link>
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-4 max-w-md mx-auto space-y-4 pb-10">
      <div className="text-center space-y-1 pt-2">
        <Badge variant="mint">Digital Wash Report Card</Badge>
        <h1 className="text-2xl font-extrabold tracking-tight">{data.studioName}</h1>
        <p className="text-xs text-[var(--sf-text-muted)]">
          Thank you, {data.customerFirstName}! Wash #{data.washCount} completed.
        </p>
      </div>

      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="font-mono font-extrabold text-lg">{data.maskedPlate}</div>
            <div className="text-xs text-[var(--sf-text-muted)]">
              {data.vehicle.brand} {data.vehicle.model} · {data.packageName}
            </div>
          </div>
          <VehicleSilhouette category={data.vehicle.category} size={48} />
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]">
            <div className="text-[var(--sf-text-muted)]">Time Taken</div>
            <div className="font-bold text-sm tabular-nums">{data.durationMinutes} min</div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]">
            <div className="text-[var(--sf-text-muted)]">Quality Check</div>
            <div className="font-bold text-sm">
              {data.qualityCheck ? (data.qualityCheck.passed ? 'Passed' : 'Re-checked') : 'Verified'}
            </div>
          </div>
        </div>

        {data.includedServices.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-semibold uppercase text-[var(--sf-text-muted)]">
              Services Performed
            </div>
            <div className="flex flex-wrap gap-1.5">
              {data.includedServices.map((srv) => (
                <Badge key={srv} variant="aqua">
                  {srv}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {data.qualityCheck?.items?.length ? (
          <div className="space-y-1.5">
            <div className="text-xs font-semibold uppercase text-[var(--sf-text-muted)]">
              QC Checklist
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {data.qualityCheck.items.map((it) => (
                <div key={it.itemId} className="flex items-center gap-1.5">
                  <span className={it.ok ? 'text-[var(--sf-mint)]' : 'text-[var(--sf-coral)]'}>
                    {it.ok ? '✓' : '×'}
                  </span>
                  <span>{it.label}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex flex-col sm:flex-row gap-2 pt-2">
          <Button variant="secondary" onClick={() => void handleShare()} className="flex-1">
            Share Report
          </Button>
          {data.googleReviewUrl ? (
            <a href={data.googleReviewUrl} target="_blank" rel="noreferrer" className="flex-1">
              <Button variant="gold" className="w-full">
                <SparkleGleamIcon size={16} />
                Leave 5★ Review
              </Button>
            </a>
          ) : (
            <Link to="/" className="flex-1">
              <Button className="w-full">Book Next Wash</Button>
            </Link>
          )}
        </div>
      </Card>
    </main>
  );
}
