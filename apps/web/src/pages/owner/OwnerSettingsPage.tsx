import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_FEATURE_FLAGS,
  formatEscPosTestPrint,
  type FeatureFlags,
  type ThermalPaperWidth,
} from '@sudsflow/shared';
import {
  clearPrintQueue,
  clearSavedPrinter,
  flushPrintQueue,
  getPrintQueue,
  getSavedPrinter,
  printEscPosOrQueue,
  scanAndPairBluetoothPrinter,
  savePrinterConfig,
} from '../../lib/printer';
import { apiRequest, ApiClientError } from '../../lib/api';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, Input, Switch } from '../../components/carwash/ui';
import { SoapSkeleton } from '../../components/carwash/WashLoaders';

interface BusinessSettings {
  businessName: string;
  tagline: string | null;
  phone: string;
  whatsappNumber: string;
  email: string | null;
  addressLine1: string | null;
  city: string;
  district: string;
  state: string;
  pincode: string;
  gstin: string | null;
  upiId: string | null;
  aboutStory: string | null;
  holdToConfirmReady: boolean;
  readyUndoDelaySeconds: number;
}

export function OwnerSettingsPage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const user = useAuthStore((s) => s.user);

  const { data, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiRequest<BusinessSettings>('/api/settings'),
  });

  const { data: featureFlags } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: () => apiRequest<FeatureFlags>('/api/settings/features'),
  });
  const stationsEnabled = (featureFlags ?? DEFAULT_FEATURE_FLAGS).sharedDevicePin;
  const [stationName, setStationName] = useState('');

  const { data: stations } = useQuery({
    queryKey: ['shared-stations'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: string;
          name: string;
          isLocked: boolean;
          isRevoked: boolean;
          autoLockSeconds: number;
        }>
      >('/api/auth/stations'),
    enabled: stationsEnabled,
  });

  const registerStationMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/auth/stations', {
        method: 'POST',
        body: JSON.stringify({ name: stationName.trim() || 'Counter Tablet', autoLockSeconds: 60 }),
      }),
    onSuccess: () => {
      setStationName('');
      void qc.invalidateQueries({ queryKey: ['shared-stations'] });
      pushToast({ title: 'Shared station registered', variant: 'success' });
    },
  });

  const updateStationMutation = useMutation({
    mutationFn: (vars: { id: string; isLocked?: boolean; isRevoked?: boolean }) =>
      apiRequest(`/api/auth/stations/${vars.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isLocked: vars.isLocked, isRevoked: vars.isRevoked }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['shared-stations'] });
      pushToast({ title: 'Station updated', variant: 'success' });
    },
  });

  const flagMutation = useMutation({
    mutationFn: (patch: Partial<FeatureFlags>) =>
      apiRequest<FeatureFlags>('/api/settings/features', {
        method: 'PUT',
        body: JSON.stringify(patch),
      }),
    onSuccess: (next) => {
      qc.setQueryData(['feature-flags'], next);
      pushToast({ title: 'Feature toggle updated' });
    },
  });

  const [businessName, setBusinessName] = useState('');
  const [tagline, setTagline] = useState('');
  const [gstin, setGstin] = useState('');
  const [upiId, setUpiId] = useState('');
  const [aboutStory, setAboutStory] = useState('');
  const [holdToConfirmReady, setHoldToConfirmReady] = useState(false);

  const [totpSecret, setTotpSecret] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [savedPrinter, setSavedPrinter] = useState(() => getSavedPrinter());
  const [paperWidth, setPaperWidth] = useState<ThermalPaperWidth>(
    () => getSavedPrinter()?.paperWidth ?? '80mm',
  );
  const [testPreview, setTestPreview] = useState<string | null>(null);
  const [queueCount, setQueueCount] = useState(() => getPrintQueue().length);

  useEffect(() => {
    if (data) {
      setBusinessName(data.businessName ?? '');
      setTagline(data.tagline ?? '');
      setGstin(data.gstin ?? '');
      setUpiId(data.upiId ?? '');
      setAboutStory(data.aboutStory ?? '');
      setHoldToConfirmReady(data.holdToConfirmReady ?? false);
    }
  }, [data]);

  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['settings'] });
      qc.invalidateQueries({ queryKey: ['public-studio'] });
      pushToast({ title: 'Settings saved', description: 'Changes are live across the studio.' });
    },
    onError: (err) => {
      pushToast({
        title: 'Save failed',
        description: err instanceof ApiClientError ? err.message : 'Check your input',
      });
    },
  });

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    updateMutation.mutate({
      businessName,
      tagline,
      gstin,
      upiId,
      aboutStory,
      holdToConfirmReady,
    });
  };

  const setup2fa = async () => {
    const res = await apiRequest<{ secret: string; otpauthUrl: string }>('/api/auth/2fa/setup', {
      method: 'POST',
    });
    setTotpSecret(res.secret);
  };

  const enable2fa = async () => {
    try {
      await apiRequest('/api/auth/2fa/enable', {
        method: 'POST',
        body: JSON.stringify({ code: totpCode }),
      });
      pushToast({ title: '2FA Enabled', description: 'Owner TOTP protection is now active.' });
      setTotpSecret('');
      setTotpCode('');
    } catch (err) {
      pushToast({
        title: 'Invalid Code',
        description: err instanceof ApiClientError ? err.message : 'Try again',
      });
    }
  };

  if (isLoading) {
    return <SoapSkeleton className="h-64 rounded-2xl" />;
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Studio Settings</h1>
        <p className="text-sm text-[var(--sf-text-muted)]">
          Configure your business identity, GSTIN, UPI QR ID, About story, and Owner 2FA.
        </p>
      </div>

      <Card>
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Business Name"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            required
          />
          <Input label="Tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} />
          <div className="grid sm:grid-cols-2 gap-4">
            <Input label="GSTIN (Optional)" value={gstin} onChange={(e) => setGstin(e.target.value)} />
            <Input label="Business UPI ID" value={upiId} onChange={(e) => setUpiId(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium">About the Car Wash (Public Website)</label>
            <textarea
              rows={4}
              value={aboutStory}
              onChange={(e) => setAboutStory(e.target.value)}
              className="w-full p-3.5 rounded-xl bg-[var(--sf-surface-raised)] border border-[var(--sf-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--sf-accent)]"
            />
          </div>
          <Switch
            checked={holdToConfirmReady}
            onChange={setHoldToConfirmReady}
            label="Require 0.4s hold-to-confirm on Ready for Pickup button"
          />
          <Button type="submit" loading={updateMutation.isPending}>
            Save Business Settings
          </Button>
        </form>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold">Owner Two-Factor Authentication (TOTP)</h2>
            <p className="text-xs text-[var(--sf-text-muted)]">
              Protect owner financial & staff controls with an authenticator app.
            </p>
          </div>
          <Badge variant={user?.totpEnabled ? 'mint' : 'gold'}>
            {user?.totpEnabled ? 'Enabled' : 'Not Enabled'}
          </Badge>
        </div>

        {!user?.totpEnabled && !totpSecret && (
          <Button variant="secondary" size="sm" onClick={setup2fa}>
            Setup Authenticator 2FA
          </Button>
        )}

        {totpSecret && (
          <div className="space-y-3 p-4 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]">
            <p className="text-xs text-[var(--sf-text-muted)]">
              Add this secret key to Google Authenticator or Authy:
            </p>
            <code className="block font-mono text-sm font-bold tracking-wider select-all">
              {totpSecret}
            </code>
            <div className="flex gap-2">
              <Input
                placeholder="Enter 6-digit code"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                maxLength={6}
              />
              <Button onClick={enable2fa}>Verify & Enable</Button>
            </div>
          </div>
        )}
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="font-bold">Features &amp; Modules</h2>
          <p className="text-xs text-[var(--sf-text-muted)]">
            Enable or disable studio capabilities without redeploying.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          {(
            [
              ['plateScanner', 'Number-Plate Scanner at Check-in'],
              ['smartEta', 'Smart ETA & Delay Predictor'],
              ['whatsappQuickReplies', 'WhatsApp Quick-Reply Buttons'],
              ['upiPaymentLinks', 'UPI Payment Links (Razorpay)'],
              ['washReportCard', 'Digital Wash Report Card'],
              ['smartUpsell', 'Smart Upsell Suggestions'],
              ['thermalPrinter', 'Bluetooth Thermal Printer (ESC/POS)'],
              ['approvalWorkflows', 'Discount & Refund Approvals'],
              ['staffTargets', 'Staff Daily Targets & Incentives'],
              ['documentExpiry', 'Vehicle Document Expiry Tracker'],
              ['careProfile', 'Car Care Profile & My Garage'],
              ['conciergeBot', 'WhatsApp Concierge Bot'],
              ['virtualQueue', 'Virtual Queue & Live Position'],
              ['evidenceVault', 'Evidence Vault (Condition Reports)'],
              ['equipmentTracker', 'Equipment & Maintenance Tracker'],
              ['utilityTracker', 'Water & Power Cost Tracker'],
              ['openingClosingChecklists', 'Opening & Closing Checklists'],
              ['sharedDevicePin', 'Shared Device PIN Switching'],
              ['demandForecast', 'Demand Forecast & Staffing Planner'],
              ['flashAutopilot', 'Flash Offer Autopilot'],
              ['aiPaintAnalyzer', 'AI Paint & Swirl Analyzer'],
              ['voiceCheckIn', 'Voice-First Hands-Free Check-In'],
              ['rainGuarantee', '48h Rain Guarantee Voucher'],
              ['crewTips', 'One-Tap Crew Tipping'],
              ['washPasses', 'Subscription Wash Passes'],
              ['valetTracker', 'Valet Pickup/Drop OTP Tracker'],
              ['householdWallet', 'Household Shared Wallet'],
              ['bayTelemetry', 'Live Bay Sensor Telemetry'],
              ['chemicalDosage', 'Chemical Dilution & Dosing'],
              ['shiftSwaps', 'Staff Shift Swap Marketplace'],
              ['outdoorGloveMode', 'Outdoor High-Contrast & Glove Mode'],
              ['evSafetyMode', 'EV High-Voltage Safety Mode'],
              ['fleetPortal', 'Corporate & Taxi Fleet Portal'],
              ['ceramicWarranty', 'Ceramic Coating Warranty Tracker'],
              ['dynamicPricing', 'Dynamic Peak/Off-Peak Pricing'],
              ['gstTallyExport', 'GSTR-1 & Tally Export'],
              ['churnRadar', 'AI Customer Churn Radar'],
              ['multiBranchBenchmarks', 'Multi-Branch Benchmark Leaderboard'],
              ['publicEcoBoard', 'Public Eco Transparency Board'],
            ] as const
          ).map(([key, label]) => {
            const flags = featureFlags ?? DEFAULT_FEATURE_FLAGS;
            return (
              <div
                key={key}
                className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]"
              >
                <Switch
                  label={label}
                  checked={flags[key]}
                  onChange={(checked) => flagMutation.mutate({ [key]: checked })}
                />
              </div>
            );
          })}
        </div>
      </Card>

      {(featureFlags ?? DEFAULT_FEATURE_FLAGS).thermalPrinter && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold">Bluetooth Thermal Printer</h2>
              <p className="text-xs text-[var(--sf-text-muted)]">
                Pair a 58mm or 80mm ESC/POS printer for token slips, key tags, and receipts.
              </p>
            </div>
            <Badge variant={savedPrinter ? 'mint' : 'default'}>
              {savedPrinter ? `Paired: ${savedPrinter.name}` : 'No printer paired'}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['58mm', '80mm'] as const).map((w) => (
              <Button
                key={w}
                type="button"
                size="sm"
                variant={paperWidth === w ? 'primary' : 'secondary'}
                onClick={() => {
                  setPaperWidth(w);
                  if (savedPrinter) {
                    const updated = { ...savedPrinter, paperWidth: w };
                    savePrinterConfig(updated);
                    setSavedPrinter(updated);
                  }
                }}
              >
                {w} Paper
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              onClick={async () => {
                const res = await scanAndPairBluetoothPrinter(paperWidth);
                if (res.ok) {
                  setSavedPrinter(res.config);
                  pushToast({ title: 'Printer paired', description: res.config.name, variant: 'success' });
                } else {
                  pushToast({ title: 'Bluetooth pairing', description: res.message, variant: 'danger' });
                }
              }}
            >
              Scan &amp; Pair Printer
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={async () => {
                const out = formatEscPosTestPrint(
                  savedPrinter?.name ?? 'SudsFlow-Demo-58/80',
                  paperWidth,
                );
                setTestPreview(out.previewText);
                const res = await printEscPosOrQueue({
                  title: 'Test Print',
                  filename: 'test-print.txt',
                  previewText: out.previewText,
                  bytes: out.bytes,
                });
                setQueueCount(getPrintQueue().length);
                pushToast({
                  title: res.printed ? 'Test printed' : 'Preview & queued',
                  description: res.message,
                  variant: res.printed ? 'success' : 'default',
                });
              }}
            >
              Test Print
            </Button>
            {savedPrinter && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  clearSavedPrinter();
                  setSavedPrinter(null);
                }}
              >
                Unpair
              </Button>
            )}
          </div>
          {queueCount > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--sf-text-muted)]">
              <span>{queueCount} offline print job(s) queued.</span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const res = await flushPrintQueue();
                  setQueueCount(res.remaining);
                  pushToast({
                    title: 'Print queue',
                    description: `Flushed ${res.flushed}, remaining ${res.remaining}`,
                    variant: 'default',
                  });
                }}
              >
                Retry Queue
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  clearPrintQueue();
                  setQueueCount(0);
                }}
              >
                Clear Queue
              </Button>
            </div>
          )}
          {testPreview && (
            <pre className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] font-mono text-xs overflow-x-auto">
              {testPreview}
            </pre>
          )}
        </Card>
      )}

      {stationsEnabled && (
        <Card className="space-y-4">
          <div>
            <h2 className="font-bold">Shared Device Stations &amp; PIN Switching</h2>
            <p className="text-xs text-[var(--sf-text-muted)]">
              Register counter tablets for 2-tap staff PIN switching with auto-lock and audit attribution.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 items-end">
            <Input
              label="Station Name"
              value={stationName}
              onChange={(e) => setStationName(e.target.value)}
              placeholder="Counter Tablet 1"
            />
            <Button
              size="sm"
              loading={registerStationMutation.isPending}
              onClick={() => registerStationMutation.mutate()}
            >
              + Register Station
            </Button>
          </div>
          <div className="divide-y divide-[var(--sf-border)]">
            {(stations ?? []).map((st) => (
              <div key={st.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold">{st.name}</span> · Auto-lock {st.autoLockSeconds}s
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant={st.isRevoked ? 'coral' : st.isLocked ? 'gold' : 'mint'}>
                    {st.isRevoked ? 'Revoked' : st.isLocked ? 'Locked' : 'Active'}
                  </Badge>
                  {!st.isRevoked && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          updateStationMutation.mutate({ id: st.id, isLocked: !st.isLocked })
                        }
                      >
                        {st.isLocked ? 'Unlock' : 'Force Lock'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          updateStationMutation.mutate({ id: st.id, isRevoked: true })
                        }
                      >
                        Revoke
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
