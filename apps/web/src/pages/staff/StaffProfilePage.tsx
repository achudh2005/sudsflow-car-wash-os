import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { formatDateIST } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { useAuthStore } from '../../stores/useAuthStore';
import { useThemeStore } from '../../stores/useThemeStore';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, Switch } from '../../components/carwash/ui';

interface SessionRow {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  isCurrent: boolean;
}

export function StaffProfilePage() {
  const user = useAuthStore((s) => s.user);
  const { outdoorMode, setOutdoorMode, leftHandMode, setLeftHandMode } = useThemeStore();
  const pushToast = useToastStore((s) => s.push);
  const qc = useQueryClient();

  const { data: sessions } = useQuery({
    queryKey: ['sessions'],
    queryFn: () => apiRequest<SessionRow[]>('/api/auth/sessions'),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/auth/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sessions'] });
      pushToast({ title: 'Session revoked' });
    },
  });

  return (
    <div className="space-y-6 max-w-xl mx-auto">
      <Card className="space-y-2">
        <Badge variant="aqua">{user?.roleSlug.toUpperCase()}</Badge>
        <h1 className="text-xl font-bold">{user?.fullName}</h1>
        <p className="text-sm text-[var(--sf-text-muted)]">{user?.phone}</p>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Bay Ergonomics</h2>
        <Switch
          checked={outdoorMode}
          onChange={setOutdoorMode}
          label="High-Contrast Outdoor Sunlight Mode"
        />
        <Switch
          checked={leftHandMode}
          onChange={setLeftHandMode}
          label="Left-Hand Primary Action Layout"
        />
      </Card>

      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Active Sessions</h2>
        <div className="space-y-2">
          {sessions?.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">
                  {s.isCurrent ? 'This Device' : 'Other Device'} · {s.ipAddress ?? 'Local'}
                </p>
                <p className="text-[11px] text-[var(--sf-text-muted)]">
                  Signed in {formatDateIST(s.createdAt)}
                </p>
              </div>
              {!s.isCurrent && (
                <Button size="sm" variant="danger" onClick={() => revokeMutation.mutate(s.id)}>
                  Revoke
                </Button>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
