import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_FEATURE_FLAGS,
  VEHICLE_CATEGORIES,
  VEHICLE_CATEGORY_LABELS,
  analyzePaintCondition,
  formatINRFromPaise,
  normalizeIndianPlate,
  recommendPackage,
  type FeatureFlags,
  type VehicleCategory,
} from '@sudsflow/shared';
import { apiRequest, ApiClientError } from '../../lib/api';
import { enqueueOutboxEvent } from '../../lib/outbox';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, Input, PlateInput } from '../../components/carwash/ui';
import { PlateScannerModal } from '../../components/carwash/PlateScannerModal';
import { VoiceCheckInButton } from '../../components/carwash/VoiceCheckInButton';
import { SparkleGleamIcon, VehicleSilhouette } from '../../components/carwash/CarWashIcons';

interface LookupResult {
  vehicle: {
    id: string;
    plateFormatted: string;
    brand: string;
    model: string;
    category: VehicleCategory;
    color: string | null;
  };
  customer: {
    id: string;
    fullName: string;
    phone: string;
    preferredLanguage: 'en' | 'ml';
  };
  visitNumber: number;
  lastPackageId: string | null;
}

interface PackageItem {
  id: string;
  name: string;
  estimatedMinutes: number;
  basePricePaise: number;
  promoPricePaise: number | null;
  categoryPrices: Array<{ vehicleCategory: string; pricePaise: number }>;
}

export function StaffRegisterPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [plateNumber, setPlateNumber] = useState('');
  const [customerId, setCustomerId] = useState<string | undefined>();
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [category, setCategory] = useState<VehicleCategory>('hatchback');
  const [packageId, setPackageId] = useState('');
  const [bayNumber, setBayNumber] = useState('Bay 1');
  const [keyTagNumber, setKeyTagNumber] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [valuables, setValuables] = useState<string[]>([]);
  const [damageNotes, setDamageNotes] = useState<Array<{ zone: string; note: string }>>([]);
  const [selectedZone, setSelectedZone] = useState('Front Bumper');
  const [damageInput, setDamageInput] = useState('');
  const [welcomeVisit, setWelcomeVisit] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [arrivalPhoto, setArrivalPhoto] = useState<string | undefined>();
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [dismissedRules, setDismissedRules] = useState<string[]>([]);
  const [paintType, setPaintType] = useState<'standard' | 'matte' | 'ceramic_coated' | 'wrapped' | 'vintage'>('standard');
  const [parkedOutdoors, setParkedOutdoors] = useState(false);

  const { data: featureFlags } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: () => apiRequest<FeatureFlags>('/api/settings/features'),
  });

  const { data: upsellSuggestions } = useQuery({
    queryKey: ['upsell-suggestions', customerId, category],
    queryFn: () =>
      apiRequest<
        Array<{
          ruleId: string;
          addonId: string;
          addonName: string;
          message: string;
          pricePaise: number;
          estimatedMinutes: number;
        }>
      >(
        `/api/packages/upsell-suggestions?vehicleCategory=${encodeURIComponent(category)}${customerId ? `&customerId=${encodeURIComponent(customerId)}` : ''}`,
      ),
    enabled: (featureFlags ?? DEFAULT_FEATURE_FLAGS).smartUpsell,
  });

  const { data: catalog } = useQuery({
    queryKey: ['packages'],
    queryFn: () => apiRequest<{ packages: PackageItem[] }>('/api/packages'),
  });

  useEffect(() => {
    if (catalog?.packages.length && !packageId) {
      setPackageId(catalog.packages[0]!.id);
    }
  }, [catalog, packageId]);

  useEffect(() => {
    const norm = normalizeIndianPlate(plateNumber);
    if (norm.length < 6 || !navigator.onLine) {
      setWelcomeVisit(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<LookupResult | null>(
          `/api/vehicles/lookup?plate=${encodeURIComponent(norm)}`,
        );
        if (res) {
          setCustomerId(res.customer.id);
          setCustomerName(res.customer.fullName);
          setCustomerPhone(res.customer.phone);
          setBrand(res.vehicle.brand);
          setModel(res.vehicle.model);
          setCategory(res.vehicle.category);
          if (res.lastPackageId) setPackageId(res.lastPackageId);
          setWelcomeVisit(res.visitNumber);
        } else {
          setWelcomeVisit(null);
          setCustomerId(undefined);
        }
      } catch {
        // ignore lookup errors
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [plateNumber]);

  const toggleValuable = (item: string) => {
    setValuables((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item],
    );
  };

  const addDamageNote = (quickNote?: string) => {
    const note = (quickNote ?? damageInput).trim();
    if (!note) return;
    setDamageNotes((prev) => [...prev, { zone: selectedZone, note }]);
    if (!quickNote) setDamageInput('');
  };

  const removeDamageNote = (index: number) => {
    setDamageNotes((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    const idempotencyKey = `checkin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const payload = {
      idempotencyKey,
      plateNumber,
      ...(customerId ? { customerId } : {}),
      customerName,
      customerPhone,
      brand: brand || 'Car',
      model: model || 'Standard',
      category,
      packageId,
      addonIds,
      bayNumber,
      keyTagNumber: keyTagNumber || undefined,
      specialInstructions: specialInstructions || undefined,
      damageNotes,
      valuablesChecklist: valuables,
    };

    try {
      if (!navigator.onLine) {
        await enqueueOutboxEvent({
          idempotencyKey,
          eventType: 'order:check_in',
          payload,
          clientTimestamp: new Date().toISOString(),
        });
        pushToast({
          title: 'Saved to Offline Outbox',
          description: 'Check-in will sync automatically when network returns.',
        });
        navigate('/staff/queue');
        return;
      }

      await apiRequest('/api/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await qc.invalidateQueries({ queryKey: ['orders'] });
      pushToast({
        title: 'Vehicle Checked In!',
        description: `${plateNumber} added to ${bayNumber}.`,
      });
      navigate('/staff/queue');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Check-in failed. Verify inputs.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Quick Vehicle Check-In</h1>
          <p className="text-xs text-[var(--sf-text-muted)]">
            Offline-capable · Auto-detects returning vehicles & customers
          </p>
        </div>
        {welcomeVisit && <Badge variant="gold">Welcome back, visit #{welcomeVisit}!</Badge>}
      </div>

      <Card>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
              <div className="flex-1">
                <PlateInput value={plateNumber} onChangeValue={setPlateNumber} />
              </div>
              {(featureFlags ?? DEFAULT_FEATURE_FLAGS).plateScanner && (
                <Button type="button" variant="secondary" onClick={() => setScannerOpen(true)}>
                  Scan Plate
                </Button>
              )}
              {(featureFlags ?? DEFAULT_FEATURE_FLAGS).voiceCheckIn && (
                <VoiceCheckInButton
                  onParsed={(res, raw) => {
                    if (res.plateCandidate) {
                      setPlateNumber(normalizeIndianPlate(res.plateCandidate));
                      pushToast({ title: 'Voice plate captured', description: res.plateCandidate });
                    } else {
                      pushToast({ title: 'Voice command heard', description: raw });
                    }
                  }}
                />
              )}
            </div>
            {arrivalPhoto && (
              <div className="flex items-center gap-2 text-xs text-[var(--sf-mint)]">
                <img
                  src={arrivalPhoto}
                  alt="Arrival vehicle"
                  className="w-12 h-9 object-cover rounded-lg border border-[var(--sf-border)]"
                />
                <span>Arrival photo attached from plate scan</span>
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Customer Name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Rahul Menon"
              required
            />
            <Input
              label="WhatsApp / Mobile"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="9847000001"
              required
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Brand"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Hyundai / Maruti"
              required
            />
            <Input
              label="Model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Creta / Swift"
              required
            />
          </div>

          {(featureFlags ?? DEFAULT_FEATURE_FLAGS).aiPaintAnalyzer && (
            <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-cyan-300">
                  AI Paint &amp; Package Advisor
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <select
                    value={paintType}
                    onChange={(e) =>
                      setPaintType(
                        e.target.value as
                          | 'standard'
                          | 'matte'
                          | 'ceramic_coated'
                          | 'wrapped'
                          | 'vintage',
                      )
                    }
                    className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs"
                  >
                    <option value="standard">Standard Paint</option>
                    <option value="matte">Matte Finish</option>
                    <option value="ceramic_coated">Ceramic Coated</option>
                    <option value="wrapped">Vinyl Wrapped</option>
                    <option value="vintage">Vintage</option>
                  </select>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={parkedOutdoors}
                      onChange={(e) => setParkedOutdoors(e.target.checked)}
                    />
                    <span>Outdoor</span>
                  </label>
                </div>
              </div>
              {(() => {
                const paint = analyzePaintCondition({
                  paintType,
                  daysSinceLastWash: 18,
                  parkedOutdoors,
                });
                const pkgRec = recommendPackage({
                  parkedOutdoors,
                  daysSinceWash: 18,
                  hasPetsOrKids: false,
                });
                return (
                  <p className="text-xs text-[var(--sf-text-muted)]">
                    Swirl risk: <strong className="uppercase">{paint.severity}</strong> ({paint.riskScore}%) ·{' '}
                    {paint.recommendation} · Suggested tier: <strong>{pkgRec.recommendedTier}</strong>
                  </p>
                );
              })()}
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-sm font-medium">Vehicle Category</label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {VEHICLE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`p-2.5 rounded-xl border text-center flex flex-col items-center gap-1 transition cursor-pointer ${
                    category === cat
                      ? 'border-[var(--sf-accent)] bg-[var(--sf-aqua-glow)] text-[var(--sf-accent)] font-semibold'
                      : 'border-[var(--sf-border)] bg-[var(--sf-surface)]'
                  }`}
                >
                  <VehicleSilhouette category={cat} size={36} />
                  <span className="text-[11px]">{VEHICLE_CATEGORY_LABELS[cat]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium">Select Wash Package</label>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {(catalog?.packages ?? []).map((pkg) => {
                const catPrice = pkg.categoryPrices.find((p) => p.vehicleCategory === category);
                const pricePaise = catPrice?.pricePaise ?? pkg.promoPricePaise ?? pkg.basePricePaise;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setPackageId(pkg.id)}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                      packageId === pkg.id
                        ? 'border-[var(--sf-accent)] bg-[var(--sf-aqua-glow)]'
                        : 'border-[var(--sf-border)] bg-[var(--sf-surface)]'
                    }`}
                  >
                    <div className="font-bold text-sm">{pkg.name}</div>
                    <div className="text-xs text-[var(--sf-text-muted)] mt-0.5 tabular-nums">
                      {formatINRFromPaise(pricePaise)} · ~{pkg.estimatedMinutes}m
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {(Array.isArray(upsellSuggestions) ? upsellSuggestions : []).filter((s) => !dismissedRules.includes(s.ruleId)).length > 0 && (
            <div className="space-y-2 p-3.5 rounded-2xl border border-[var(--sf-aqua)]/40 bg-[var(--sf-aqua-glow)]/20">
              <div className="text-xs font-bold text-[var(--sf-accent)]">
                Recommended Add-Ons
              </div>
              <div className="flex flex-wrap gap-2">
                {(Array.isArray(upsellSuggestions) ? upsellSuggestions : [])
                  .filter((s) => !dismissedRules.includes(s.ruleId))
                  .map((s) => {
                    const added = addonIds.includes(s.addonId);
                    return (
                      <div key={s.ruleId} className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant={added ? 'primary' : 'secondary'}
                          onClick={() => {
                            if (!added) {
                              setAddonIds((prev) => [...prev, s.addonId]);
                              if (customerId && navigator.onLine) {
                                void apiRequest('/api/packages/upsell-events', {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    ruleId: s.ruleId,
                                    customerId,
                                    outcome: 'accepted',
                                    revenuePaise: s.pricePaise,
                                  }),
                                }).catch(() => {});
                              }
                            } else {
                              setAddonIds((prev) => prev.filter((id) => id !== s.addonId));
                            }
                          }}
                        >
                          {added ? '✓ ' : '+ '}
                          {s.addonName} ({formatINRFromPaise(s.pricePaise)})
                        </Button>
                        {!added && (
                          <button
                            type="button"
                            aria-label={`Dismiss ${s.addonName}`}
                            onClick={() => {
                              setDismissedRules((prev) => [...prev, s.ruleId]);
                              if (customerId && navigator.onLine) {
                                void apiRequest('/api/packages/upsell-events', {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    ruleId: s.ruleId,
                                    customerId,
                                    outcome: 'declined',
                                  }),
                                }).catch(() => {});
                              }
                            }}
                            className="min-h-[40px] px-2 text-xs text-[var(--sf-text-muted)] cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <Input label="Assign Bay" value={bayNumber} onChange={(e) => setBayNumber(e.target.value)} />
            <Input
              label="Key Tag #"
              value={keyTagNumber}
              onChange={(e) => setKeyTagNumber(e.target.value)}
              placeholder="KT-12"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium">Valuables Left Inside</span>
            <div className="flex flex-wrap gap-2">
              {['Dashcam', 'Sunglasses', 'Toll Tag / Cash', 'Documents'].map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleValuable(item)}
                  className={`px-3 py-2 rounded-xl text-xs font-medium border cursor-pointer ${
                    valuables.includes(item)
                      ? 'bg-[var(--sf-accent)] text-[var(--sf-accent-contrast)] border-transparent'
                      : 'border-[var(--sf-border)]'
                  }`}
                >
                  {valuables.includes(item) ? '✓ ' : ''}
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 p-3.5 rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Pre-Wash Damage Annotation</span>
              <Badge variant={damageNotes.length > 0 ? 'gold' : 'default'}>
                {damageNotes.length} noted
              </Badge>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                'Front Bumper',
                'Rear Bumper',
                'Left Side',
                'Right Side',
                'Windshield',
                'Bonnet',
                'Roof',
                'Alloy / Tyre',
              ].map((zone) => (
                <button
                  key={zone}
                  type="button"
                  onClick={() => setSelectedZone(zone)}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-medium border cursor-pointer ${
                    selectedZone === zone
                      ? 'bg-[var(--sf-gold)]/20 border-[var(--sf-gold)] text-[var(--sf-text)] font-semibold'
                      : 'border-[var(--sf-border)] bg-[var(--sf-surface-raised)]'
                  }`}
                >
                  {zone}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['Scratch', 'Dent', 'Paint Chip', 'Crack'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => addDamageNote(tag)}
                  className="min-h-[40px] px-3 rounded-xl text-xs border border-[var(--sf-border)] hover:border-[var(--sf-accent)] cursor-pointer"
                >
                  + {tag} on {selectedZone}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                aria-label="Custom damage note"
                value={damageInput}
                onChange={(e) => setDamageInput(e.target.value)}
                placeholder={`Note for ${selectedZone}...`}
              />
              <Button type="button" variant="secondary" onClick={() => addDamageNote()}>
                Add
              </Button>
            </div>
            {damageNotes.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {damageNotes.map((d, idx) => (
                  <button
                    key={`${d.zone}-${d.note}-${idx}`}
                    type="button"
                    onClick={() => removeDamageNote(idx)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-[var(--sf-gold)]/15 border border-[var(--sf-gold)]/40 cursor-pointer"
                    title="Tap to remove"
                  >
                    <span className="font-semibold">{d.zone}:</span>
                    <span>{d.note}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <Input
            label="Special Instructions"
            value={specialInstructions}
            onChange={(e) => setSpecialInstructions(e.target.value)}
            placeholder="e.g. Tar spot on left door, do not spray engine bay"
          />

          {error && <p className="text-sm text-[var(--sf-coral)] font-medium">{error}</p>}

          <Button type="submit" size="staff" loading={submitting} className="w-full">
            <SparkleGleamIcon size={20} />
            Check In Vehicle
          </Button>
        </form>
      </Card>

      <PlateScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onConfirm={(plate, photo) => {
          setPlateNumber(plate);
          if (photo) setArrivalPhoto(photo);
          pushToast({ title: 'Plate filled', description: `Confirm ${plate} and submit.` });
        }}
      />
    </div>
  );
}
