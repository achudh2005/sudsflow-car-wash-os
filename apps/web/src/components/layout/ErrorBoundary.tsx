import { Component, type ErrorInfo, type ReactNode } from 'react';
import { WashTunnelIcon } from '../carwash/CarWashIcons';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected interface error occurred.',
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[SudsFlow ErrorBoundary]', error, info.componentStack);
  }

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="min-h-screen flex items-center justify-center p-6 bg-[var(--sf-surface)] text-[var(--sf-text)]"
      >
        <div className="glass-card max-w-md w-full rounded-2xl p-6 space-y-4 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--sf-coral)]/15 text-[var(--sf-coral)] flex items-center justify-center">
            <WashTunnelIcon size={24} />
          </div>
          <h1 className="text-xl font-bold">Something went wrong</h1>
          <p className="text-sm text-[var(--sf-text-muted)]">
            {this.state.message}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[48px] px-5 rounded-2xl bg-[var(--sf-accent)] text-[var(--sf-accent-contrast)] font-semibold cursor-pointer"
            >
              Reload Studio
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.assign('/');
              }}
              className="min-h-[48px] px-5 rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface-raised)] font-medium cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
