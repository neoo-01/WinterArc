/**
 * @file src/utils/previewAuth.ts
 * Localhost/dev-only query-param resolver (?autostart=preview&fresh=1) for synthetic preview mode without Firestore.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/AuthGateAndShell.tsx, src/components/WinterArcIntro.tsx, src/context/GymDataContext.tsx
 * - Tests: src/utils/previewAuth.test.ts
 * - Note: SECURITY INVARIANT: Never enable synthetic preview on production hostnames.
 */
export type LocalPreviewMode = 'none' | 'dashboard' | 'onboarding' | 'tabsetup';

export interface LocalPreviewInput {
  search: string;
  hostname: string;
  isDev: boolean;
}

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * Resolves whether local headless preview mode is active.
 * Strictly restricted to Vite dev mode or localhost hosts so production builds
 * on public domains always enforce real Firebase Authentication.
 * Even when active, preview mode uses isolated synthetic local state and never
 * reads or writes Firestore.
 */
export function resolveLocalPreviewMode(input: LocalPreviewInput): LocalPreviewMode {
  const host = (input.hostname || '').toLowerCase();
  const isLocalOrDev = Boolean(input.isDev) || LOCAL_HOSTNAMES.has(host);
  if (!isLocalOrDev) {
    return 'none';
  }

  const params = new URLSearchParams(input.search || '');
  const raw = (params.get('autostart') || '').trim().toLowerCase();
  if (raw === '1' || raw === 'dashboard' || raw === 'preview') {
    return 'dashboard';
  }
  if (raw === 'onboarding') {
    return 'onboarding';
  }
  if (raw === 'tabsetup' || raw === 'tabs') {
    return 'tabsetup';
  }
  return 'none';
}

export function shouldResetLocalPreviewStorage(search: string): boolean {
  const params = new URLSearchParams(search || '');
  return params.get('fresh') === '1';
}

export function getBrowserLocalPreviewMode(): LocalPreviewMode {
  if (typeof window === 'undefined') return 'none';
  return resolveLocalPreviewMode({
    search: window.location.search,
    hostname: window.location.hostname,
    isDev: Boolean(import.meta.env?.DEV),
  });
}
