import { Link } from 'react-router-dom';
import { useAuthStore } from '../../stores/useAuthStore';
import { Badge, Button, Card } from '../../components/carwash/ui';
import { WashTunnelIcon } from '../../components/carwash/CarWashIcons';

export function PermissionDeniedPage() {
  const user = useAuthStore((s) => s.user);
  const homePath = user ? (user.roleSlug === 'staff' ? '/staff' : '/owner') : '/login';

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-[var(--sf-surface)]">
      <Card className="max-w-md w-full text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--sf-coral)]/15 text-[var(--sf-coral)] flex items-center justify-center">
          <WashTunnelIcon size={24} />
        </div>
        <Badge variant="coral">403 · Access Restricted</Badge>
        <h1 className="text-xl font-bold">Permission Denied</h1>
        <p className="text-sm text-[var(--sf-text-muted)]">
          Your current role does not have access to this studio section. Contact the studio owner if you need elevated permissions.
        </p>
        <div className="pt-2 flex justify-center">
          <Link to={homePath}>
            <Button>Return to {user ? 'Your Portal' : 'Sign In'}</Button>
          </Link>
        </div>
      </Card>
    </main>
  );
}

export function NotFoundPage() {
  const user = useAuthStore((s) => s.user);
  const homePath = user ? (user.roleSlug === 'staff' ? '/staff' : '/owner') : '/';

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-[var(--sf-surface)]">
      <Card className="max-w-md w-full text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--sf-accent)]/15 text-[var(--sf-accent)] flex items-center justify-center">
          <WashTunnelIcon size={24} />
        </div>
        <Badge variant="aqua">404 · Page Not Found</Badge>
        <h1 className="text-xl font-bold">Bay Not Found</h1>
        <p className="text-sm text-[var(--sf-text-muted)]">
          The page you requested does not exist or may have moved.
        </p>
        <div className="pt-2 flex justify-center gap-3">
          <Link to={homePath}>
            <Button>Go to {user ? 'Dashboard' : 'Home'}</Button>
          </Link>
        </div>
      </Card>
    </main>
  );
}
