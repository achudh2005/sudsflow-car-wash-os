import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest, ApiClientError, getApiBase, setApiBase } from '../../lib/api';
import { useAuthStore, type AuthUser } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { WashTunnelIcon } from '../../components/carwash/CarWashIcons';
import { Badge, Button, Card, Input, Modal } from '../../components/carwash/ui';

export function LoginPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const pushToast = useToastStore((s) => s.push);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needsTotp, setNeedsTotp] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [serverUrl, setServerUrl] = useState(() => getApiBase());
  const [showServerConfig, setShowServerConfig] = useState(false);

  const [forceChangeOpen, setForceChangeOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [pendingRedirect, setPendingRedirect] = useState('/staff');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest<{ accessToken: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier,
          password,
          ...(needsTotp && totpCode ? { totpCode } : {}),
        }),
      });
      setSession(data.accessToken, data.user);
      const target =
        data.user.roleSlug === 'owner' || data.user.roleSlug === 'manager' ? '/owner' : '/staff';

      if (data.user.mustChangePassword) {
        setPendingRedirect(target);
        setForceChangeOpen(true);
      } else {
        pushToast({ title: `Welcome back, ${data.user.fullName}` });
        navigate(target);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        const details = err.details as { requiresTotp?: boolean } | undefined;
        if (details?.requiresTotp) {
          setNeedsTotp(true);
          setError('Enter the 6-digit code from your authenticator app.');
        } else {
          if (err.code === 'ERR_NETWORK' || err.status === 404) {
            setShowServerConfig(true);
          }
          setError(err.message);
        }
      } else {
        setShowServerConfig(true);
        setError('Unable to reach the SudsFlow API server. Check Server URL below.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForceChange = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: password, newPassword }),
      });
      pushToast({ title: 'Password updated', description: 'Your account is now secured.' });
      setForceChangeOpen(false);
      navigate(pendingRedirect);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not update password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--sf-surface)]">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[var(--sf-accent)] text-[var(--sf-accent-contrast)] flex items-center justify-center shadow-lg">
              <WashTunnelIcon size={24} />
            </div>
            <span className="text-2xl font-extrabold tracking-tight">SudsFlow</span>
          </Link>
          <p className="text-sm text-[var(--sf-text-muted)]">
            Owner & Staff Studio Portal — Pala, Kerala
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4" data-testid="login-form">
            <Input
              label="Email or Mobile Number"
              data-testid="login-identifier"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="owner@sudsflow.in or +919847000001"
              required
            />
            <Input
              label="Password"
              type="password"
              data-testid="login-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
            {needsTotp && (
              <Input
                label="2FA Authenticator Code"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="123456"
                maxLength={6}
                inputMode="numeric"
                required
              />
            )}

            {error && (
              <p className="text-sm text-[var(--sf-coral)] font-medium" role="alert">
                {error}
              </p>
            )}

            <Button type="submit" loading={loading} className="w-full" data-testid="login-submit">
              Sign In to Studio
            </Button>

            <div className="flex items-center justify-between text-xs pt-1">
              <Link to="/forgot-password" className="text-[var(--sf-accent)] hover:underline">
                Forgot password?
              </Link>
              <button
                type="button"
                onClick={() => setShowServerConfig((v) => !v)}
                className="text-[var(--sf-text-muted)] hover:text-[var(--sf-text)] underline cursor-pointer"
              >
                Server URL
              </button>
              <Link to="/" className="text-[var(--sf-text-muted)] hover:text-[var(--sf-text)]">
                ← Back to website
              </Link>
            </div>

            {showServerConfig && (
              <div className="pt-3 border-t border-[var(--sf-border)] space-y-2">
                <Input
                  label="API Server URL (for Mobile APK / LAN)"
                  value={serverUrl}
                  onChange={(e) => {
                    setServerUrl(e.target.value);
                    setApiBase(e.target.value);
                  }}
                  placeholder="http://192.168.1.10:4000"
                  hint="Enter your PC/Cloud API URL when using the Android APK."
                />
              </div>
            )}
          </form>

          {import.meta.env.DEV && (
            <div className="mt-6 pt-4 border-t border-[var(--sf-border)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--sf-text-muted)]">
                  Dev Demo Quick-Fill
                </span>
                <Badge variant="gold">Dev Only</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setIdentifier('owner@sudsflow.in');
                    setPassword('Owner@1234');
                  }}
                >
                  Fill Owner
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setIdentifier('staff1@sudsflow.in');
                    setPassword('Staff@1234');
                  }}
                >
                  Fill Staff
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={forceChangeOpen}
        onClose={() => {}}
        title="Set Your New Password"
      >
        <form onSubmit={handleForceChange} className="space-y-4">
          <p className="text-sm text-[var(--sf-text-muted)]">
            First login detected. Please set a strong personal password (8+ chars, uppercase,
            lowercase, and a number).
          </p>
          <Input
            label="New Password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <Button type="submit" loading={loading} className="w-full">
            Save Password & Continue
          </Button>
        </form>
      </Modal>
    </div>
  );
}
