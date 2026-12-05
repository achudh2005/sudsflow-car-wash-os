import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, EmptyState } from '../../components/carwash/ui';
import { SparkleGleamIcon, WashTunnelIcon } from '../../components/carwash/CarWashIcons';

export function StaffDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.push);

  return (
    <div className="space-y-5 max-w-xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <Badge variant="aqua">Bay Ready</Badge>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1">
            Hi, {user?.fullName.split(' ')[0]}
          </h1>
          <p className="text-xs text-[var(--sf-text-muted)]">
            Mobile-first staff bay console · 64px+ tap targets
          </p>
        </div>
        <div className="w-11 h-11 rounded-2xl bg-[var(--sf-aqua-glow)] text-[var(--sf-accent)] flex items-center justify-center">
          <WashTunnelIcon size={22} />
        </div>
      </div>

      <Button
        size="staff"
        className="w-full shadow-lg"
        onClick={() =>
          pushToast({
            title: 'Phase 2 Operations Coming Next',
            description: 'Quick Vehicle Check-In & Ready-for-Pickup go live in Phase 2.',
          })
        }
      >
        <SparkleGleamIcon size={22} />
        Quick Vehicle Check-In (Phase 2)
      </Button>

      <EmptyState
        title="No active jobs assigned yet"
        description="No cars in the bay yet. Perfect time for a coffee. Phase 2 will connect live wash bays, QC checklists, and offline outbox sync."
      />

      <Card className="space-y-2">
        <h2 className="text-sm font-bold">Role Isolation Active</h2>
        <p className="text-xs text-[var(--sf-text-muted)]">
          Your staff account is strictly scoped to bay operations. Financial totals, profit reports,
          and other staff salaries are protected by backend RBAC.
        </p>
      </Card>
    </div>
  );
}
