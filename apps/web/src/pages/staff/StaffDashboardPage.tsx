import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  DEFAULT_FEATURE_FLAGS,
  ORDER_STATUS_LABELS,
  computeChemicalDosage,
  formatINRFromPaise,
  type FeatureFlags,
  type OrderStatus,
  type VehicleCategory,
} from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useAuthStore } from '../../stores/useAuthStore';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import { Badge, Button, Card } from '../../components/carwash/ui';
import { SparkleGleamIcon, WashTunnelIcon } from '../../components/carwash/CarWashIcons';

interface StaffOrder {
  id: string;
  plateFormatted: string;
  packageName: string;
  status: OrderStatus;
  bayNumber: string | null;
}

interface LiveTargetData {
  myProgress: {
    carsCredited: number;
    targetCars: number;
    reworkCount: number;
    totalIncentivePaise: number;
    targetHit: boolean;
  };
  teamTotals: {
    completedCarsToday: number;
    teamTargetCars: number;
  };
}

export function StaffDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const { isOnline, pendingCount } = useRealtimeSync();
  const [outdoorContrast, setOutdoorContrast] = useState(false);
  const [gloveMode, setGloveMode] = useState(false);
  const [dosageCat, setDosageCat] = useState<VehicleCategory>('suv');

  const { data: featureFlags } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: () => apiRequest<FeatureFlags>('/api/settings/features'),
  });
  const targetsEnabled = (featureFlags ?? DEFAULT_FEATURE_FLAGS).staffTargets;

  const { data: liveTargets } = useQuery({
    queryKey: ['targets-live'],
    queryFn: () => apiRequest<LiveTargetData>('/api/people/targets/live'),
    enabled: targetsEnabled,
  });

  const { data: myJobs } = useQuery({
    queryKey: ['orders', 'mine'],
    queryFn: () => apiRequest<StaffOrder[]>('/api/orders?mine=true'),
  });

  return (
    <div
      className={`space-y-5 max-w-xl mx-auto ${outdoorContrast ? 'contrast-125 brightness-105' : ''} ${gloveMode ? 'text-base' : ''}`}
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant={isOnline ? 'mint' : 'coral'}>
              {isOnline ? 'Live Sync' : 'Offline Mode'}
            </Badge>
            {pendingCount > 0 && <Badge variant="gold">{pendingCount} Pending Sync</Badge>}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1">
            Hi, {user?.fullName.split(' ')[0]}
          </h1>
        </div>
        <div className="w-11 h-11 rounded-2xl bg-[var(--sf-aqua-glow)] text-[var(--sf-accent)] flex items-center justify-center">
          <WashTunnelIcon size={22} />
        </div>
      </div>

      <Link to="/staff/register" className="block">
        <Button size="staff" className="w-full shadow-lg">
          <SparkleGleamIcon size={22} />
          Quick Vehicle Check-In
        </Button>
      </Link>

      {targetsEnabled && liveTargets?.myProgress && (
        <Card className="flex items-center justify-between gap-4 border-[var(--sf-aqua)]/40 bg-[var(--sf-aqua-glow)]/15">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold">My Daily Target</span>
              {liveTargets.myProgress.targetHit && (
                <Badge variant="mint">Target Hit!</Badge>
              )}
            </div>
            <div className="text-xs text-[var(--sf-text-muted)] mt-1">
              {liveTargets.myProgress.carsCredited} / {liveTargets.myProgress.targetCars} cars · Team:{' '}
              {liveTargets.teamTotals.completedCarsToday}/{liveTargets.teamTotals.teamTargetCars}
            </div>
            {liveTargets.myProgress.totalIncentivePaise > 0 && (
              <div className="text-xs font-bold text-[var(--sf-mint)] mt-1 tabular-nums">
                Est. Incentive: {formatINRFromPaise(liveTargets.myProgress.totalIncentivePaise)}
              </div>
            )}
          </div>
          <div className="w-14 h-14 rounded-full border-4 border-[var(--sf-accent)] flex items-center justify-center font-extrabold text-sm tabular-nums">
            {Math.min(
              100,
              Math.round(
                (liveTargets.myProgress.carsCredited /
                  Math.max(1, liveTargets.myProgress.targetCars)) *
                  100,
              ),
            )}
            %
          </div>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size={gloveMode ? 'staff' : 'sm'}
          variant={outdoorContrast ? 'primary' : 'secondary'}
          onClick={() => setOutdoorContrast((v) => !v)}
        >
          {outdoorContrast ? 'Sunlight High-Contrast: ON' : 'Sunlight High-Contrast'}
        </Button>
        <Button
          type="button"
          size={gloveMode ? 'staff' : 'sm'}
          variant={gloveMode ? 'primary' : 'secondary'}
          onClick={() => setGloveMode((v) => !v)}
        >
          {gloveMode ? 'Wet-Glove Tap Mode: ON' : 'Wet-Glove Tap Mode'}
        </Button>
      </div>

      {(featureFlags ?? DEFAULT_FEATURE_FLAGS).chemicalDosage && (
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold">Chemical Dilution &amp; Dosing Guide</span>
            <select
              value={dosageCat}
              onChange={(e) => setDosageCat(e.target.value as VehicleCategory)}
              className="rounded-lg bg-[var(--sf-surface)] border border-[var(--sf-border)] px-2 py-1 text-xs"
            >
              <option value="two_wheeler">2-Wheeler</option>
              <option value="hatchback">Hatchback</option>
              <option value="sedan">Sedan</option>
              <option value="suv">SUV</option>
            </select>
          </div>
          {(() => {
            const d = computeChemicalDosage({ category: dosageCat, dirtLevel: 'medium' });
            return (
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="p-2 rounded-lg bg-[var(--sf-surface)]">
                  <div className="font-bold text-[var(--sf-accent)]">{d.snowFoamMl}ml</div>
                  <div className="text-[var(--sf-text-muted)]">Snow Foam</div>
                </div>
                <div className="p-2 rounded-lg bg-[var(--sf-surface)]">
                  <div className="font-bold text-[var(--sf-accent)]">{d.apcMl}ml</div>
                  <div className="text-[var(--sf-text-muted)]">APC</div>
                </div>
                <div className="p-2 rounded-lg bg-[var(--sf-surface)]">
                  <div className="font-bold text-[var(--sf-accent)]">{d.tyreDressingMl}ml</div>
                  <div className="text-[var(--sf-text-muted)]">Tyre Gel</div>
                </div>
                <div className="p-2 rounded-lg bg-[var(--sf-surface)]">
                  <div className="font-bold text-[var(--sf-accent)]">{d.ceramicSprayMl}ml</div>
                  <div className="text-[var(--sf-text-muted)]">Ceramic</div>
                </div>
              </div>
            );
          })()}
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Link to="/staff/queue">
          <Card className="text-center hover:border-[var(--sf-accent)] transition">
            <div className="text-sm font-bold">Vehicle Queue</div>
            <div className="text-xs text-[var(--sf-text-muted)] mt-0.5">All active bays</div>
          </Card>
        </Link>
        <Link to="/staff/qc">
          <Card className="text-center hover:border-[var(--sf-accent)] transition">
            <div className="text-sm font-bold">Quality Check</div>
            <div className="text-xs text-[var(--sf-text-muted)] mt-0.5">Inspect & pass</div>
          </Card>
        </Link>
      </div>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm">My Assigned Jobs</h2>
          <Link to="/staff/attendance" className="text-xs text-[var(--sf-accent)] hover:underline">
            Attendance →
          </Link>
        </div>
        {!myJobs || myJobs.length === 0 ? (
          <p className="text-xs text-[var(--sf-text-muted)]">
            No jobs currently assigned to you. Check the Vehicle Queue to pick up a bay.
          </p>
        ) : (
          <div className="space-y-2">
            {myJobs.slice(0, 5).map((job) => (
              <div
                key={job.id}
                className="flex items-center justify-between p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]"
              >
                <div>
                  <div className="font-mono font-bold text-sm">{job.plateFormatted}</div>
                  <div className="text-xs text-[var(--sf-text-muted)]">{job.packageName}</div>
                </div>
                <Badge variant="aqua">{ORDER_STATUS_LABELS[job.status]}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
