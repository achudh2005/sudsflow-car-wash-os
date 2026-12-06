import { Link } from 'react-router-dom';
import { Button, Card } from '../../components/carwash/ui';
import { WashTunnelIcon } from '../../components/carwash/CarWashIcons';

export function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[var(--sf-surface)] text-[var(--sf-text)]">
      <header className="border-b border-[var(--sf-border)] bg-[var(--sf-surface-glass)] backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-extrabold">
            <WashTunnelIcon size={20} className="text-[var(--sf-accent)]" />
            <span>SudsFlow</span>
          </Link>
          <Link to="/">
            <Button size="sm" variant="secondary">
              Back to Home
            </Button>
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <h1 className="text-3xl font-extrabold tracking-tight">Privacy Policy &amp; Data Deletion</h1>
        <Card className="space-y-4 text-sm text-[var(--sf-text-muted)] leading-relaxed">
          <p>
            <strong>SudsFlow: Car Wash Business OS</strong> processes only the data needed to run
            vehicle check-in, wash bay operations, billing, and WhatsApp pickup notifications.
          </p>
          <h2 className="text-base font-bold text-[var(--sf-text)]">1. Permissions Used</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>Camera &amp; Photos:</strong> Used by staff only when capturing before/after
              vehicle inspection photos or expense receipts.
            </li>
            <li>
              <strong>Push Notifications:</strong> Used for operational bay, quality-check, and
              owner alerts.
            </li>
            <li>
              <strong>Network State:</strong> Used to queue offline check-ins safely in the local
              outbox and sync when connectivity returns.
            </li>
          </ul>
          <h2 className="text-base font-bold text-[var(--sf-text)]">2. Account &amp; Data Deletion</h2>
          <p>
            Customers and staff may request export or deletion of personal records (name, phone,
            vehicle history) at any time by contacting the studio owner or emailing{' '}
            <a href="mailto:hello@abccarwash.in" className="text-[var(--sf-accent)] underline">
              hello@abccarwash.in
            </a>
            . Marketing WhatsApp reminders can be stopped immediately by replying{' '}
            <code>STOP</code>.
          </p>
        </Card>
      </main>
    </div>
  );
}
