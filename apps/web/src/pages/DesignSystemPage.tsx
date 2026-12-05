import { useState } from 'react';
import { VEHICLE_CATEGORIES, VEHICLE_CATEGORY_LABELS } from '@sudsflow/shared';
import {
  FoamCannonIcon,
  MicrofibreIcon,
  PressureJetIcon,
  RotatingBrushIcon,
  SparkleGleamIcon,
  SqueegeeIcon,
  TyreShineIcon,
  VehicleSilhouette,
  WashTunnelIcon,
  WaxBottleIcon,
} from '../components/carwash/CarWashIcons';
import {
  BubbleStreamProgress,
  SoapSkeleton,
  WheelDropletsLoader,
  WiperLoader,
} from '../components/carwash/WashLoaders';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PlateInput,
  Switch,
} from '../components/carwash/ui';
import { useThemeStore } from '../stores/useThemeStore';
import { useToastStore } from '../stores/useToastStore';

export function DesignSystemPage() {
  const { mode, setMode, outdoorMode, setOutdoorMode, leftHandMode, setLeftHandMode } =
    useThemeStore();
  const pushToast = useToastStore((s) => s.push);
  const [plate, setPlate] = useState('KL05AB1234');
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="min-h-screen py-10 px-4 sm:px-8 max-w-6xl mx-auto space-y-10">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--sf-border)] pb-6">
        <div>
          <Badge variant="aqua">Car Wash Design Language</Badge>
          <h1 className="text-3xl font-extrabold tracking-tight mt-2">
            SudsFlow Design System (`/design`)
          </h1>
          <p className="text-sm text-[var(--sf-text-muted)] mt-1">
            Ocean navy, electric aqua, foam white, chrome silver, warm gold, coral & mint — crafted
            for 360px phones and studio bays.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['light', 'dark', 'system'] as const).map((m) => (
            <Button
              key={m}
              size="sm"
              variant={mode === m && !outdoorMode ? 'primary' : 'secondary'}
              onClick={() => {
                setOutdoorMode(false);
                setMode(m);
              }}
            >
              {m.toUpperCase()}
            </Button>
          ))}
          <Button
            size="sm"
            variant={outdoorMode ? 'gold' : 'secondary'}
            onClick={() => setOutdoorMode(!outdoorMode)}
          >
            ☀ Outdoor Mode
          </Button>
        </div>
      </header>

      <section className="space-y-4">
        <h2 className="text-lg font-bold">1. Custom Car Wash Iconography & Silhouettes</h2>
        <Card>
          <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-4 text-center">
            {[
              ['Tunnel', WashTunnelIcon],
              ['Foam', FoamCannonIcon],
              ['Jet', PressureJetIcon],
              ['Brush', RotatingBrushIcon],
              ['Towel', MicrofibreIcon],
              ['Wax', WaxBottleIcon],
              ['Tyre', TyreShineIcon],
              ['Squeegee', SqueegeeIcon],
              ['Gleam', SparkleGleamIcon],
            ].map(([name, Icon]) => {
              const Comp = Icon as typeof WashTunnelIcon;
              return (
                <div
                  key={name as string}
                  className="flex flex-col items-center gap-2 p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]"
                >
                  <Comp size={24} className="text-[var(--sf-accent)]" />
                  <span className="text-xs font-medium">{name as string}</span>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4 mt-6">
            {VEHICLE_CATEGORIES.map((cat) => (
              <div
                key={cat}
                className="flex flex-col items-center gap-2 p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]"
              >
                <VehicleSilhouette category={cat} size={56} className="text-[var(--sf-text)]" />
                <span className="text-xs font-medium">{VEHICLE_CATEGORY_LABELS[cat]}</span>
              </div>
            ))}
          </div>
        </Card>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold">2. Signature Loaders & Soap-Film Skeletons</h2>
        <Card className="grid sm:grid-cols-2 gap-6">
          <div className="space-y-4">
            <WheelDropletsLoader label="Foam bath in progress..." />
            <div>
              <WiperLoader label="Clearing windshield..." />
            </div>
            <div className="space-y-1.5">
              <span className="text-xs text-[var(--sf-text-muted)]">Bubble Stream Progress (72%)</span>
              <BubbleStreamProgress progress={72} />
            </div>
          </div>
          <div className="space-y-3">
            <SoapSkeleton className="h-5 w-2/3 rounded-xl" />
            <SoapSkeleton className="h-4 w-full rounded-xl" />
            <SoapSkeleton className="h-12 w-full rounded-2xl" />
          </div>
        </Card>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold">3. Buttons, Badges, Inputs & Controls</h2>
        <Card className="space-y-6">
          <div className="flex flex-wrap gap-3">
            <Button
              size="staff"
              onClick={() =>
                pushToast({
                  title: 'Squeaky clean!',
                  description: 'Customer notified via WhatsApp.',
                })
              }
            >
              <SparkleGleamIcon size={20} />
              Ready for Pickup (64px Staff CTA)
            </Button>
            <Button variant="secondary" onClick={() => setModalOpen(true)}>
              Open Modal / Bottom Sheet
            </Button>
            <Button variant="gold">VIP Gold Action</Button>
            <Button variant="danger">Cancel Order</Button>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge variant="aqua">Washing Started</Badge>
            <Badge variant="mint">Ready for Pickup</Badge>
            <Badge variant="gold">VIP Member</Badge>
            <Badge variant="coral">Overdue Bay</Badge>
            <Badge>Waiting</Badge>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <PlateInput value={plate} onChangeValue={setPlate} />
            <Input label="Customer Phone (E.164)" placeholder="+91 98470 00001" />
          </div>

          <div className="flex flex-wrap gap-6">
            <Switch
              checked={outdoorMode}
              onChange={setOutdoorMode}
              label="High-contrast Outdoor Mode"
            />
            <Switch
              checked={leftHandMode}
              onChange={setLeftHandMode}
              label="Left-hand Staff Navigation"
            />
          </div>
        </Card>
      </section>

      <section className="grid sm:grid-cols-2 gap-6">
        <EmptyState
          title="No cars in the bay yet."
          description="Perfect time for a coffee. Tap Check-In when the next vehicle arrives."
          action={<Button size="sm">Register Vehicle</Button>}
        />
        <ErrorState
          message="Could not reach WhatsApp Cloud API. Messages are queued safely in the outbox."
          onRetry={() => pushToast({ title: 'Retrying connection...' })}
        />
      </section>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Mobile Bottom Sheet / Desktop Modal">
        <p className="text-sm text-[var(--sf-text-muted)] mb-4">
          Responsive dialog that slides up as a bottom sheet on 360px phones and centers on desktop.
        </p>
        <Button onClick={() => setModalOpen(false)}>Done</Button>
      </Modal>
    </div>
  );
}
