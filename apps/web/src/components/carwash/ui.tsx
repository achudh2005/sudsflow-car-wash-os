import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatIndianPlate } from '@sudsflow/shared';
import { useToastStore } from '../../stores/useToastStore';
import { SparkleGleamIcon, WashTunnelIcon } from './CarWashIcons';
import { WheelDropletsLoader } from './WashLoaders';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
type ButtonSize = 'sm' | 'md' | 'staff';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--sf-accent)] text-[var(--sf-accent-contrast)] hover:opacity-95 shadow-md squeaky-shine',
  secondary:
    'bg-[var(--sf-surface-raised)] text-[var(--sf-text)] border border-[var(--sf-border)] hover:border-[var(--sf-accent)]',
  ghost: 'bg-transparent text-[var(--sf-text)] hover:bg-[var(--sf-border)]/40',
  danger: 'bg-[var(--sf-coral)] text-white hover:opacity-95',
  gold: 'bg-[var(--sf-gold)] text-[#061A2E] font-semibold hover:opacity-95 squeaky-shine',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-3.5 text-sm rounded-xl',
  md: 'min-h-[48px] px-5 text-sm font-medium rounded-2xl',
  staff: 'min-h-[64px] px-7 text-base font-semibold rounded-2xl w-full sm:w-auto',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-accent)] cursor-pointer ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    >
      {loading ? <WheelDropletsLoader label="Working..." /> : children}
    </button>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`glass-card rounded-2xl p-5 ${className}`}>{children}</div>
  );
}

type BadgeVariant = 'default' | 'aqua' | 'mint' | 'gold' | 'coral';

const badgeClasses: Record<BadgeVariant, string> = {
  default: 'bg-[var(--sf-border)]/60 text-[var(--sf-text)]',
  aqua: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-500/30',
  mint: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30',
  gold: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
  coral: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30',
};

export function Badge({
  variant = 'default',
  children,
  className = '',
}: {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${badgeClasses[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, id, className = '', ...props }: InputProps) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-[var(--sf-text)]">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full min-h-[48px] px-4 rounded-xl bg-[var(--sf-surface-raised)] border text-[var(--sf-text)] placeholder:text-[var(--sf-text-muted)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--sf-accent)] transition ${
          error ? 'border-[var(--sf-coral)]' : 'border-[var(--sf-border)]'
        } ${className}`}
        {...props}
      />
      {hint && !error && <p className="text-xs text-[var(--sf-text-muted)]">{hint}</p>}
      {error && (
        <p className="text-xs text-[var(--sf-coral)] font-medium" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function PlateInput({
  value,
  onChangeValue,
  label = 'Vehicle Registration Number',
  error,
}: {
  value: string;
  onChangeValue: (val: string) => void;
  label?: string;
  error?: string;
}) {
  const [focused, setFocused] = useState(false);
  const display = focused ? value : value ? formatIndianPlate(value) : '';

  return (
    <Input
      label={label}
      value={display}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={(e) => onChangeValue(e.target.value.toUpperCase())}
      placeholder="KL 05 AB 1234"
      error={error}
      className="font-mono text-lg tracking-wider uppercase font-semibold"
      hint="Supports Kerala/Indian plates (KL 05 AB 1234) and BH-series (22 BH 1234 AA)"
    />
  );
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-3 min-h-[48px] cursor-pointer group"
    >
      <span
        className={`relative inline-flex h-7 w-12 shrink-0 rounded-full border-2 border-transparent transition-colors ${
          checked ? 'bg-[var(--sf-accent)]' : 'bg-[var(--sf-border)]'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </span>
      <span className="text-sm font-medium text-[var(--sf-text)]">{label}</span>
    </button>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
          />
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="relative z-10 w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--sf-surface-raised)] border border-[var(--sf-border)] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold tracking-tight">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-[var(--sf-border)]/40 cursor-pointer"
              >
                ✕
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center text-center py-12 px-6">
      <div className="w-14 h-14 rounded-2xl bg-[var(--sf-aqua-glow)] text-[var(--sf-accent)] flex items-center justify-center mb-4">
        <WashTunnelIcon size={28} />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-[var(--sf-text-muted)] max-w-md">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="border-[var(--sf-coral)]/40 bg-rose-500/5 p-6 text-center">
      <p className="text-sm font-medium text-[var(--sf-coral)]">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-3">
          Try Again
        </Button>
      )}
    </Card>
  );
}

export function ToastViewport() {
  const { toasts, dismiss } = useToastStore();
  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="pointer-events-auto glass-card rounded-2xl p-4 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <SparkleGleamIcon size={18} className="text-[var(--sf-accent)] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">{t.title}</p>
                {t.description && (
                  <p className="text-xs text-[var(--sf-text-muted)] mt-0.5">{t.description}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-xs text-[var(--sf-text-muted)] hover:text-[var(--sf-text)] px-2 py-1"
            >
              ✕
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
