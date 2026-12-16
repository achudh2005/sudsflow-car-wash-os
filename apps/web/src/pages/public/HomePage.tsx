import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { formatINRFromPaise } from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { Badge, Button, Card } from '../../components/carwash/ui';
import {
  FoamCannonIcon,
  MicrofibreIcon,
  PressureJetIcon,
  RotatingBrushIcon,
  SparkleGleamIcon,
  TyreShineIcon,
  WashTunnelIcon,
  WaxBottleIcon,
} from '../../components/carwash/CarWashIcons';

interface PublicStudioData {
  businessName: string;
  tagline: string;
  phone: string;
  whatsappNumber: string;
  addressLine1: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  carsWashedCount: number;
  openingHours?: Array<{ day: string; isOpen: boolean; openTime: string; closeTime: string }>;
  packages: Array<{
    id: string;
    name: string;
    description: string;
    includedServices: string[];
    estimatedMinutes: number;
    basePricePaise: number;
    promoPricePaise: number | null;
    isFeatured: boolean;
  }>;
}

const FAQS = [
  {
    q: 'Do I need to install an app to know when my car is ready?',
    a: 'Never. As soon as our team finishes quality inspection and taps Ready for Pickup, you receive an instant WhatsApp message with a live status & UPI bill link.',
  },
  {
    q: 'Is pH-neutral snow foam safe for ceramic coated cars?',
    a: 'Yes. We use pH-neutral snow foam, a strict two-bucket wash method, and dedicated microfibre towels per vehicle.',
  },
  {
    q: 'How can I pay at pickup?',
    a: 'Pay via UPI QR (Google Pay, PhonePe, Paytm), cash, or card right from your status link or at the studio desk.',
  },
];

export function HomePage() {
  const [sliderPos, setSliderPos] = useState(55);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const { data: studio } = useQuery({
    queryKey: ['public-studio'],
    queryFn: () => apiRequest<PublicStudioData>('/api/public/studio'),
  });

  const { data: studioMetrics } = useQuery({
    queryKey: ['public-studio-metrics'],
    queryFn: () =>
      apiRequest<{ totalWashes: number; available: boolean; litresSaved: number; label: string }>(
        '/api/public/studio-metrics',
      ),
  });

  const waDigits = (studio?.whatsappNumber ?? '+919847000001').replace(/\D/g, '');

  return (
    <div className="min-h-screen bg-[var(--sf-surface)] text-[var(--sf-text)]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-[var(--sf-border)] bg-[var(--sf-surface-glass)] backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--sf-accent)] text-[var(--sf-accent-contrast)] flex items-center justify-center">
              <WashTunnelIcon size={20} />
            </div>
            <span className="font-extrabold text-lg tracking-tight">SudsFlow</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--sf-text-muted)]">
            <a href="#features" className="hover:text-[var(--sf-text)]">Features</a>
            <a href="#packages" className="hover:text-[var(--sf-text)]">Packages</a>
            <a href="#before-after" className="hover:text-[var(--sf-text)]">Gallery</a>
            <Link to="/about" className="hover:text-[var(--sf-text)]">About</Link>
            <Link to="/design" className="hover:text-[var(--sf-text)]">Design System</Link>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login">
              <Button size="sm">Studio Login</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden py-16 sm:py-24 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="space-y-6"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="mint">● Open Now in {studio?.city ?? 'Pala'}, Kerala</Badge>
              <Badge variant="gold">
                {studio?.carsWashedCount ?? 300}+ Cars Washed
              </Badge>
            </div>
            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.05]">
              Your car&apos;s ready.{' '}
              <span className="text-[var(--sf-accent)]">Without the phone call.</span>
            </h1>
            <p className="text-base sm:text-lg text-[var(--sf-text-muted)] max-w-xl">
              {studio?.tagline ??
                'Studio-grade snow foam washing, digital quality checks, and instant WhatsApp pickup alerts — powered by SudsFlow Car Wash Business OS.'}
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="#packages">
                <Button size="md">View Wash Packages</Button>
              </a>
              <a
                href={`https://wa.me/${waDigits}?text=${encodeURIComponent('Hi! I would like to book a car wash.')}`}
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="secondary" size="md">
                  Book on WhatsApp
                </Button>
              </a>
            </div>
            {studioMetrics?.available && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--sf-mint)]/10 border border-[var(--sf-mint)]/30 text-xs text-[var(--sf-mint)] font-semibold">
                <span>
                  Eco Transparency: {studioMetrics.totalWashes} washes · {studioMetrics.litresSaved}L
                  water saved
                </span>
              </div>
            )}
          </motion.div>

          {/* Animated WhatsApp Phone Mockup */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="relative mx-auto w-full max-w-sm"
          >
            <div className="glass-card rounded-[2rem] p-5 border-2 border-[var(--sf-accent)]/30 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--sf-border)] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-teal-500/20 text-teal-500 flex items-center justify-center font-bold">
                    A
                  </div>
                  <div>
                    <div className="text-sm font-bold">{studio?.businessName ?? 'ABC Car Wash'}</div>
                    <div className="text-[11px] text-[var(--sf-mint)]">Official WhatsApp Alert</div>
                  </div>
                </div>
                <Badge variant="aqua">Live</Badge>
              </div>

              <div className="rounded-2xl bg-[var(--sf-surface)] p-4 text-sm space-y-2 border border-[var(--sf-border)]">
                <p>
                  Hello <strong>Rahul</strong>! Your vehicle{' '}
                  <span className="font-mono font-bold">KL 05 AB 1234</span> has been successfully
                  washed and is now <strong>ready for pickup!</strong>
                </p>
                <p className="text-xs text-[var(--sf-accent)] underline">
                  https://sudsflow.in/status/kl05-live
                </p>
                <div className="flex justify-end text-[11px] text-[var(--sf-text-muted)]">
                  10:42 AM ✓✓
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[var(--sf-text-muted)] pt-1">
                <span>1-Tap Ready Notification</span>
                <span className="text-[var(--sf-mint)] font-semibold">Delivered</span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 4-Step How It Works */}
      <section className="py-16 px-4 sm:px-6 border-y border-[var(--sf-border)] bg-[var(--sf-surface-raised)]">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-center mb-10">
            How SudsFlow Works
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { step: '01', title: 'Fast Plate Check-In', desc: 'Staff scan or type KL 05 AB 1234 in 5 seconds, even offline.', icon: WashTunnelIcon },
              { step: '02', title: 'Foam & Bay Tracking', desc: 'Live wash bay progress with snow foam, brushes, and interior care.', icon: FoamCannonIcon },
              { step: '03', title: 'Quality Inspection', desc: '6-point checklist verified before tapping Ready for Pickup.', icon: SparkleGleamIcon },
              { step: '04', title: 'Instant WhatsApp', desc: 'Customer receives pickup alert, live link, and UPI QR bill.', icon: WaxBottleIcon },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.step} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-[var(--sf-accent)]">
                      STEP {item.step}
                    </span>
                    <Icon size={22} className="text-[var(--sf-accent)]" />
                  </div>
                  <h3 className="font-bold text-base">{item.title}</h3>
                  <p className="text-sm text-[var(--sf-text-muted)]">{item.desc}</p>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Features Bento Grid */}
      <section id="features" className="py-16 px-4 sm:px-6 max-w-7xl mx-auto space-y-8">
        <div className="text-center max-w-2xl mx-auto">
          <Badge variant="aqua">Complete Business OS</Badge>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-2">
            Built for Staff Phones, Owner Control & Customer Delight
          </h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { group: 'Operations', title: 'Offline-First Bay Board', desc: 'IndexedDB outbox syncs check-ins when Wi-Fi drops.', icon: PressureJetIcon },
            { group: 'Customer Experience', title: 'Bilingual Status Link', desc: 'Live English & Malayalam status page with zero app install.', icon: MicrofibreIcon },
            { group: 'Growth', title: '14-Day Auto Reminders', desc: 'Smart WhatsApp follow-ups & loyalty wash credits.', icon: RotatingBrushIcon },
            { group: 'Owner Control', title: 'Integer-Paise P&L & RBAC', desc: 'Live revenue, expenses, staff performance & audit logs.', icon: TyreShineIcon },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} className="space-y-2.5 hover:border-[var(--sf-accent)] transition">
                <Badge>{f.group}</Badge>
                <div className="pt-1 text-[var(--sf-accent)]">
                  <Icon size={24} />
                </div>
                <h3 className="font-bold">{f.title}</h3>
                <p className="text-sm text-[var(--sf-text-muted)]">{f.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Live Packages from DB */}
      <section id="packages" className="py-16 px-4 sm:px-6 bg-[var(--sf-surface-raised)] border-y border-[var(--sf-border)]">
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="text-center">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Studio Packages & Pricing
            </h2>
            <p className="text-sm text-[var(--sf-text-muted)] mt-1">
              Pulled live from our PostgreSQL catalog — transparent INR pricing.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(studio?.packages ?? []).map((pkg) => (
              <Card
                key={pkg.id}
                className={`flex flex-col justify-between space-y-4 ${
                  pkg.isFeatured ? 'border-2 border-[var(--sf-accent)]' : ''
                }`}
              >
                <div className="space-y-2">
                  {pkg.isFeatured && <Badge variant="aqua">Most Popular</Badge>}
                  <h3 className="text-lg font-bold">{pkg.name}</h3>
                  <p className="text-xs text-[var(--sf-text-muted)]">{pkg.description}</p>
                  <div className="pt-2">
                    <span className="text-2xl font-extrabold tabular-nums">
                      {formatINRFromPaise(pkg.promoPricePaise ?? pkg.basePricePaise)}
                    </span>
                    <span className="text-xs text-[var(--sf-text-muted)]">
                      {' '}· ~{pkg.estimatedMinutes} mins
                    </span>
                  </div>
                  <ul className="space-y-1 pt-2 text-xs text-[var(--sf-text-muted)]">
                    {pkg.includedServices.map((s) => (
                      <li key={s}>✓ {s}</li>
                    ))}
                  </ul>
                </div>
                <a
                  href={`https://wa.me/${waDigits}?text=${encodeURIComponent(`Hi! I want to book ${pkg.name}.`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button size="sm" variant={pkg.isFeatured ? 'primary' : 'secondary'} className="w-full">
                    Book Package
                  </Button>
                </a>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Before / After Drag Slider */}
      <section id="before-after" className="py-16 px-4 sm:px-6 max-w-4xl mx-auto space-y-6">
        <div className="text-center">
          <h2 className="text-2xl font-extrabold tracking-tight">Before & After Studio Shine</h2>
          <p className="text-sm text-[var(--sf-text-muted)] mt-1">
            Drag the slider to compare pre-wash road grime vs. snow foam & wax finish.
          </p>
        </div>
        <Card className="p-3">
          <div className="relative h-64 sm:h-80 rounded-2xl overflow-hidden select-none bg-[#061A2E]">
            {/* After Layer */}
            <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/30 via-[#061A2E] to-teal-500/30 flex items-center justify-center">
              <div className="text-center text-white space-y-2">
                <SparkleGleamIcon size={40} className="mx-auto text-cyan-300" />
                <p className="font-bold text-lg">AFTER: Mirror Gloss & Ceramic Seal</p>
              </div>
            </div>
            {/* Before Layer */}
            <div
              style={{ width: `${sliderPos}%` }}
              className="absolute inset-y-0 left-0 overflow-hidden bg-stone-800 border-r-2 border-cyan-400 flex items-center justify-center"
            >
              <div className="text-center text-stone-300 space-y-2 px-4 whitespace-nowrap">
                <p className="font-bold text-lg">BEFORE: Monsoon Mud & Dust</p>
              </div>
            </div>
            <input
              type="range"
              min={5}
              max={95}
              value={sliderPos}
              onChange={(e) => setSliderPos(Number(e.target.value))}
              aria-label="Before and after comparison slider"
              className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
            />
          </div>
        </Card>
      </section>

      {/* FAQ */}
      <section className="py-12 px-4 sm:px-6 max-w-3xl mx-auto space-y-4">
        <h2 className="text-2xl font-extrabold tracking-tight text-center">FAQ</h2>
        {FAQS.map((item, idx) => (
          <Card key={item.q} className="p-4">
            <button
              type="button"
              onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
              className="w-full text-left font-semibold flex items-center justify-between gap-4 cursor-pointer"
            >
              <span>{item.q}</span>
              <span>{openFaq === idx ? '−' : '+'}</span>
            </button>
            {openFaq === idx && (
              <p className="mt-2 text-sm text-[var(--sf-text-muted)]">{item.a}</p>
            )}
          </Card>
        ))}
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--sf-border)] py-10 px-4 sm:px-6 text-sm text-[var(--sf-text-muted)]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <strong className="text-[var(--sf-text)]">
              {studio?.businessName ?? 'ABC Car Wash & Detailing Studio'}
            </strong>{' '}
            · {studio?.addressLine1 ?? 'Main Road'}, {studio?.city ?? 'Pala'}, Kerala
          </div>
          <div className="flex gap-5">
            <Link to="/about" className="hover:text-[var(--sf-text)]">About</Link>
            <Link to="/design" className="hover:text-[var(--sf-text)]">Design System</Link>
            <Link to="/login" className="hover:text-[var(--sf-text)]">Staff / Owner Login</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
