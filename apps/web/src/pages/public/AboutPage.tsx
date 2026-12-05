import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { Badge, Button, Card } from '../../components/carwash/ui';
import { WashTunnelIcon } from '../../components/carwash/CarWashIcons';

interface PublicAbout {
  businessName: string;
  aboutStory: string | null;
  aboutValues: string[] | null;
  city: string;
  district: string;
  state: string;
}

export function AboutPage() {
  const { data: studio } = useQuery({
    queryKey: ['public-studio'],
    queryFn: () => apiRequest<PublicAbout>('/api/public/studio'),
  });

  const skills = [
    'Full-Stack Development',
    'Machine Learning',
    'Database Systems',
    'Desktop Application Development',
    'TypeScript & React',
    'PostgreSQL & Security',
  ];

  return (
    <div className="min-h-screen bg-[var(--sf-surface)] text-[var(--sf-text)]">
      <header className="border-b border-[var(--sf-border)] bg-[var(--sf-surface-glass)] backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-extrabold">
            <WashTunnelIcon size={20} className="text-[var(--sf-accent)]" />
            <span>SudsFlow</span>
          </Link>
          <div className="flex gap-2">
            <Link to="/"><Button size="sm" variant="secondary">Home</Button></Link>
            <Link to="/login"><Button size="sm">Studio Login</Button></Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        {/* About the Car Wash (Owner-Editable from Settings) */}
        <section className="space-y-4">
          <Badge variant="mint">About the Car Wash</Badge>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            {studio?.businessName ?? 'ABC Car Wash & Detailing Studio'}
          </h1>
          <Card className="space-y-4">
            <p className="text-base leading-relaxed text-[var(--sf-text-muted)]">
              {studio?.aboutStory ??
                'Located in Pala, Kottayam, Kerala, we combine studio-grade snow foam washing with instant WhatsApp pickup notifications.'}
            </p>
            {studio?.aboutValues && studio.aboutValues.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-3 pt-2">
                {studio.aboutValues.map((val) => (
                  <div
                    key={val}
                    className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] text-sm font-medium"
                  >
                    ✓ {val}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </section>

        {/* About the Developer — Achudh Shaji */}
        <section className="space-y-4">
          <Badge variant="gold">Built with Care</Badge>
          <Card className="grid md:grid-cols-[200px_1fr] gap-6 items-center">
            <div className="w-44 h-44 mx-auto rounded-3xl bg-gradient-to-br from-cyan-500/20 to-[#061A2E] border-2 border-[var(--sf-accent)]/40 flex flex-col items-center justify-center text-center p-4">
              <span className="text-4xl font-extrabold text-[var(--sf-accent)]">AS</span>
              <span className="text-xs text-[var(--sf-text-muted)] mt-1">Pala, Kottayam</span>
            </div>
            <div className="space-y-3">
              <h2 className="text-2xl font-extrabold">Achudh Shaji</h2>
              <p className="text-sm text-[var(--sf-text-muted)]">
                Full-stack developer based in <strong>Pala, Kottayam, Kerala</strong>. Pursuing MCA
                at <strong>Amal Jyothi College of Engineering, Kanjirapally</strong>; BCA graduate
                from <strong>Amrita University, Mysore</strong>.
              </p>
              <p className="text-sm text-[var(--sf-text-muted)]">
                <strong>Why I built SudsFlow:</strong> Car wash teams in Kerala spend half their
                day answering &ldquo;Is my car ready?&rdquo; calls while owners lack real-time
                visibility into bays, cash, and repeat customers. SudsFlow turns one tap into an
                instant WhatsApp update and a clean, auditable business ledger.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {skills.map((s) => (
                  <Badge key={s} variant="aqua">{s}</Badge>
                ))}
              </div>
              <div className="flex flex-wrap gap-3 pt-2">
                <a
                  href="https://github.com/achudh2005"
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button size="sm" variant="secondary">GitHub · @achudh2005</Button>
                </a>
                <a
                  href="https://linkedin.com/in/achudh-shaji"
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button size="sm" variant="secondary">LinkedIn · achudh-shaji</Button>
                </a>
              </div>
            </div>
          </Card>
        </section>
      </main>
    </div>
  );
}
