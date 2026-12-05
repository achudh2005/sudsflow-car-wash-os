import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SqueegeeIcon, TyreShineIcon, WashTunnelIcon } from './CarWashIcons';

export function LaunchWashLoader({ onDone }: { onDone?: () => void }) {
  const [visible, setVisible] = useState(() => {
    try {
      return !sessionStorage.getItem('sudsflow-launched');
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!visible) {
      onDone?.();
      return;
    }
    const timer = setTimeout(() => {
      try {
        sessionStorage.setItem('sudsflow-launched', '1');
      } catch {
        // ignore
      }
      setVisible(false);
      onDone?.();
    }, 2300);
    return () => clearTimeout(timer);
  }, [visible, onDone]);

  const skip = () => {
    try {
      sessionStorage.setItem('sudsflow-launched', '1');
    } catch {
      // ignore
    }
    setVisible(false);
    onDone?.();
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35 } }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#04101D] text-white px-6"
          role="status"
          aria-label="SudsFlow Studio Loading"
        >
          <div className="relative w-72 h-40 flex items-center justify-center overflow-hidden rounded-3xl border border-cyan-400/20 bg-[#061A2E]/90 shadow-2xl">
            {/* Wash Tunnel Arch */}
            <div className="absolute inset-x-10 top-4 bottom-6 rounded-t-full border-2 border-cyan-400/30" />
            {/* Spray Jets */}
            <motion.div
              animate={{ opacity: [0.2, 1, 0.2], scaleY: [0.8, 1.15, 0.8] }}
              transition={{ duration: 0.6, repeat: Infinity }}
              className="absolute top-6 left-1/2 -translate-x-1/2 flex gap-6"
            >
              <div className="w-1 h-8 rounded-full bg-gradient-to-b from-cyan-300 to-transparent" />
              <div className="w-1 h-10 rounded-full bg-gradient-to-b from-teal-300 to-transparent" />
              <div className="w-1 h-8 rounded-full bg-gradient-to-b from-cyan-300 to-transparent" />
            </motion.div>
            {/* Car Driving Through */}
            <motion.svg
              initial={{ x: -120 }}
              animate={{ x: 0 }}
              transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
              width="96"
              height="52"
              viewBox="0 0 80 44"
              fill="none"
              className="relative z-10 text-cyan-300 mt-6"
            >
              <path
                d="M7 29v-6l8-11h26l11 8h15a4 4 0 0 1 4 4v5h-5M25 29h30"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="20" cy="31" r="5.5" fill="#04101D" stroke="currentColor" strokeWidth="2.2" />
              <circle cx="60" cy="31" r="5.5" fill="#04101D" stroke="currentColor" strokeWidth="2.2" />
            </motion.svg>
            {/* Light Sweep */}
            <motion.div
              initial={{ x: '-120%' }}
              animate={{ x: '160%' }}
              transition={{ delay: 1.2, duration: 0.8, ease: 'easeInOut' }}
              className="absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-[-20deg]"
            />
          </div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="mt-6 flex items-center gap-2.5"
          >
            <WashTunnelIcon className="text-cyan-400" size={26} />
            <span className="text-2xl font-bold tracking-tight">SudsFlow</span>
          </motion.div>
          <p className="mt-1 text-xs text-cyan-200/70 tracking-wide uppercase">
            Car Wash Business OS
          </p>

          <button
            type="button"
            onClick={skip}
            className="mt-8 text-xs text-cyan-300/80 hover:text-white underline underline-offset-4 min-h-[44px] px-4"
          >
            Skip intro
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function WaterLevelRouteBar({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div className="fixed top-0 inset-x-0 z-50 h-1 bg-cyan-950/20 overflow-hidden">
      <motion.div
        initial={{ x: '-100%' }}
        animate={{ x: '0%' }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="h-full bg-gradient-to-r from-cyan-400 via-teal-300 to-cyan-500"
      />
    </div>
  );
}

export function WheelDropletsLoader({ label = 'Washing...' }: { label?: string }) {
  return (
    <div className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--sf-text-muted)]" role="status">
      <motion.span
        animate={{ rotate: 360 }}
        transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
        className="inline-flex text-[var(--sf-accent)]"
      >
        <TyreShineIcon size={20} />
      </motion.span>
      <span>{label}</span>
    </div>
  );
}

export function WiperLoader({ label = 'Clearing...' }: { label?: string }) {
  return (
    <div className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--sf-text-muted)]" role="status">
      <motion.span
        animate={{ rotate: [-35, 35, -35] }}
        transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
        className="inline-flex origin-bottom text-[var(--sf-accent)]"
      >
        <SqueegeeIcon size={20} />
      </motion.span>
      <span>{label}</span>
    </div>
  );
}

export function BubbleStreamProgress({ progress }: { progress: number }) {
  const clamped = Math.max(0, Math.min(100, progress));
  return (
    <div className="w-full h-3 rounded-full bg-[var(--sf-border)] overflow-hidden p-0.5">
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${clamped}%` }}
        transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-300"
      />
    </div>
  );
}

export function SoapSkeleton({ className = 'h-6 w-full rounded-xl' }: { className?: string }) {
  return <div className={`soap-skeleton ${className}`} aria-hidden="true" />;
}
