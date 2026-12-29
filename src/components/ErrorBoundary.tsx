/**
 * @file src/components/ErrorBoundary.tsx
 * React error boundary wrapping the app tree with recovery controls (including stale-PWA cache reset).
 *
 * Links:
 * - Imports: src/utils/pwaAutoUpdate.ts, src/utils/pwaRecovery.ts
 * - Imported by: src/App.tsx
 * - Note: Mounted in src/App.tsx; delegates hard cache recovery to forceFreshPwaReload in pwaRecovery.ts.
 */
import React from 'react';
import { isChunkLoadErrorMessage } from '../utils/pwaAutoUpdate';
import { forceFreshPwaReload } from '../utils/pwaRecovery';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  reloading: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', reloading: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Something unexpected happened.',
      reloading: false,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info);
  }

  private handleHardReload = () => {
    this.setState({ reloading: true });
    void forceFreshPwaReload({
      unregisterServiceWorkers: true,
      bypassCooldown: true,
    });
  };

  render() {
    if (this.state.hasError) {
      const isUpdateError = isChunkLoadErrorMessage(this.state.message);
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--text)]">
          <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
            <h1 className="text-xl font-semibold">
              {isUpdateError ? 'Finish updating WinterArc' : 'Something went wrong'}
            </h1>
            <p className="text-sm text-[var(--muted)]">
              {isUpdateError
                ? 'A newer version was loaded while the app was open. Your logged data is safe — tap below to refresh cleanly.'
                : 'Your logged data is safe locally and will sync when ready. Try reloading the app.'}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={this.state.reloading}
                onClick={this.handleHardReload}
                className="px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-medium cursor-pointer disabled:opacity-70"
              >
                {this.state.reloading
                  ? 'Updating…'
                  : isUpdateError
                    ? 'Update & reload'
                    : 'Clear cache & reload'}
              </button>
              <button
                type="button"
                disabled={this.state.reloading}
                onClick={() => window.location.reload()}
                className="px-4 py-2.5 rounded-xl border border-[var(--border)] text-sm font-medium cursor-pointer disabled:opacity-70"
              >
                Reload
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
