import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest, ApiClientError } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { Button, Card, Input } from '../../components/carwash/ui';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const pushToast = useToastStore((s) => s.push);

  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [identifier, setIdentifier] = useState('');
  const [channel, setChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devOtp, setDevOtp] = useState<string | undefined>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const requestOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ sent: boolean; devOtp?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier, channel }),
      });
      setDevOtp(res.devOtp);
      setStep('confirm');
      pushToast({ title: 'OTP Sent', description: `Check your ${channel} for the 6-digit code.` });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const confirmReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ identifier, otp, newPassword }),
      });
      pushToast({ title: 'Password Reset', description: 'You can now sign in with your new password.' });
      navigate('/login');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Invalid or expired OTP');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--sf-surface)]">
      <Card className="w-full max-w-md space-y-5">
        <div>
          <h1 className="text-xl font-bold">Reset Password</h1>
          <p className="text-sm text-[var(--sf-text-muted)] mt-1">
            Receive a 6-digit verification code via WhatsApp or Email.
          </p>
        </div>

        {step === 'request' ? (
          <form onSubmit={requestOtp} className="space-y-4">
            <Input
              label="Registered Email or Mobile"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
            <div className="flex gap-2">
              {(['whatsapp', 'email'] as const).map((ch) => (
                <Button
                  key={ch}
                  type="button"
                  size="sm"
                  variant={channel === ch ? 'primary' : 'secondary'}
                  onClick={() => setChannel(ch)}
                  className="flex-1 capitalize"
                >
                  {ch}
                </Button>
              ))}
            </div>
            {error && <p className="text-sm text-[var(--sf-coral)]">{error}</p>}
            <Button type="submit" loading={loading} className="w-full">
              Send OTP
            </Button>
          </form>
        ) : (
          <form onSubmit={confirmReset} className="space-y-4">
            {devOtp && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs">
                Dev Mode OTP: <strong className="font-mono">{devOtp}</strong>
              </div>
            )}
            <Input
              label="6-Digit OTP"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              maxLength={6}
              inputMode="numeric"
              required
            />
            <Input
              label="New Password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            {error && <p className="text-sm text-[var(--sf-coral)]">{error}</p>}
            <Button type="submit" loading={loading} className="w-full">
              Reset Password
            </Button>
          </form>
        )}

        <Link to="/login" className="block text-center text-xs text-[var(--sf-accent)] hover:underline">
          ← Back to login
        </Link>
      </Card>
    </div>
  );
}
