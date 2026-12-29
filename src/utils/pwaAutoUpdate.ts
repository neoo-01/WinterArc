/**
 * @file src/utils/pwaAutoUpdate.ts
 * Coordinates safe prompt-mode Service Worker update handoffs plus HTTP cache/SPA fallback policy helpers.
 *
 * Links:
 * - Imports: none
 * - Imported by: server.ts, src/AuthGateAndShell.tsx, src/components/ErrorBoundary.tsx, src/components/SettingsModal.tsx, src/components/WinterArcIntro.tsx, src/main.tsx, src/utils/pwaRecovery.ts
 * - Tests: src/utils/pwaAutoUpdate.test.ts
 * - Note: CRITICAL LINK: `getStaticCacheControl` and `shouldServeSpaFallback` are actively imported by `server.ts` — DO NOT delete them!
 */
export const PWA_UPDATE_STORAGE_KEY = 'winterarc_pwa_update_handoff_v1';
export const PWA_RELOAD_COOLDOWN_MS = 15_000;
export const PWA_RESUME_CHECK_THROTTLE_MS = 5 * 60 * 1000;
// Shared window event names linking src/main.tsx, src/utils/pwaRecovery.ts, src/AuthGateAndShell.tsx, and src/components/SettingsModal.tsx.
export const SW_UPDATE_READY_EVENT = 'winterarc:sw-update-ready';
export const SW_UPDATE_CLEARED_EVENT = 'winterarc:sw-update-cleared';

export interface PwaUpdateHandoffState {
  reloadedAt: number;
  introConsumed: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Ignore restricted/private-mode storage errors
  }
  return null;
}

export function readUpdateHandoff(storage: StorageLike | null = getDefaultStorage()): PwaUpdateHandoffState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PWA_UPDATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PwaUpdateHandoffState>;
    if (typeof parsed.reloadedAt !== 'number' || !Number.isFinite(parsed.reloadedAt)) {
      return null;
    }
    return {
      reloadedAt: parsed.reloadedAt,
      introConsumed: Boolean(parsed.introConsumed),
    };
  } catch {
    return null;
  }
}

export function canReloadForPwaUpdate(
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  const existing = readUpdateHandoff(storage);
  if (!existing) return true;
  const elapsed = nowMs - existing.reloadedAt;
  return elapsed < 0 || elapsed >= PWA_RELOAD_COOLDOWN_MS;
}

export function markReloadingForPwaUpdate(
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    const payload: PwaUpdateHandoffState = {
      reloadedAt: nowMs,
      introConsumed: false,
    };
    storage.setItem(PWA_UPDATE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage write errors
  }
}

/**
 * Returns true once right after an automatic intro update reload so the user
 * never sits through the 3-second intro twice back-to-back.
 */
export function consumeSkipIntroAfterPwaUpdate(
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  const existing = readUpdateHandoff(storage);
  if (!existing || existing.introConsumed) return false;
  const elapsed = nowMs - existing.reloadedAt;
  if (elapsed < 0 || elapsed > PWA_RELOAD_COOLDOWN_MS) {
    try {
      storage?.removeItem(PWA_UPDATE_STORAGE_KEY);
    } catch {
      // ignore
    }
    return false;
  }
  try {
    storage?.setItem(
      PWA_UPDATE_STORAGE_KEY,
      JSON.stringify({ reloadedAt: existing.reloadedAt, introConsumed: true })
    );
  } catch {
    // ignore
  }
  return true;
}

export function hasRecentPwaUpdateHandoff(
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  const existing = readUpdateHandoff(storage);
  if (!existing) return false;
  const elapsed = nowMs - existing.reloadedAt;
  return elapsed >= 0 && elapsed <= PWA_RELOAD_COOLDOWN_MS;
}

export function shouldCheckUpdateOnResume(
  lastCheckMs: number,
  nowMs: number = Date.now()
): boolean {
  return nowMs - lastCheckMs >= PWA_RESUME_CHECK_THROTTLE_MS;
}

// Intro-window flag retained for WinterArcIntro closeIntroUpdateWindow() handshake.
// (Removed unused shouldTriggerIntroUpdateReload / isIntroUpdateWindowOpen / PWA_INTRO_RELOAD_WINDOW_MS during cleanup.)
let introWindowOpen = true;

export function closeIntroUpdateWindow(): void {
  introWindowOpen = false;
  void introWindowOpen;
}

export const PWA_CACHE_BUST_PARAM = '_wa_r';

const CHUNK_ERROR_PATTERNS: RegExp[] = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /loading (?:css )?chunk \S+ failed/i,
  /unable to preload css/i,
  /failed to load module script/i,
  /expected a javascript(?:-or-wasm)? module script/i,
  /strict mime type checking is enforced/i,
];

export function isChunkLoadErrorMessage(message: unknown): boolean {
  if (typeof message !== 'string' || !message.trim()) return false;
  return CHUNK_ERROR_PATTERNS.some((re) => re.test(message));
}

function normalizePathname(rawPath: string): string {
  const withoutHash = rawPath.split('#')[0] || '/';
  const withoutQuery = withoutHash.split('?')[0] || '/';
  return withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
}

const STATIC_EXT_RE = /\.[a-z0-9]{2,12}$/i;

export function shouldServeSpaFallback(rawPath: string): boolean {
  const pathname = normalizePathname(rawPath);
  if (pathname === '/' || pathname === '/index.html') return true;
  if (pathname.startsWith('/api/') || pathname === '/api') return false;
  if (pathname.startsWith('/assets/') || pathname === '/assets') return false;
  const lastSegment = pathname.slice(pathname.lastIndexOf('/') + 1);
  if (lastSegment && STATIC_EXT_RE.test(lastSegment)) return false;
  return true;
}

const NO_STORE_FILES = new Set([
  '/',
  '/index.html',
  '/sw.js',
  '/push-sw.js',
  '/registerSW.js',
  '/manifest.webmanifest',
  // Emitted by vite.config.ts and read by Settings -> "Check for updates"; must never be cached by HTTP or SW.
  '/version.json',
]);

export function getStaticCacheControl(rawPath: string): string {
  const pathname = normalizePathname(rawPath);
  if (NO_STORE_FILES.has(pathname) || /^\/workbox-[^/]+\.js$/i.test(pathname)) {
    return 'no-cache, no-store, must-revalidate';
  }
  if (pathname.startsWith('/assets/')) {
    return 'public, max-age=31536000, immutable';
  }
  return 'public, max-age=3600';
}

export function buildCacheBustUrl(currentHref: string, nowMs: number = Date.now()): string {
  try {
    const url = new URL(currentHref);
    url.searchParams.set(PWA_CACHE_BUST_PARAM, String(nowMs));
    return url.toString();
  } catch {
    return currentHref;
  }
}

export function stripCacheBustParam(currentHref: string): string | null {
  try {
    const url = new URL(currentHref);
    if (!url.searchParams.has(PWA_CACHE_BUST_PARAM)) return null;
    url.searchParams.delete(PWA_CACHE_BUST_PARAM);
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Shape of `/version.json` emitted by `vite.config.ts` (and served fresh with
 * `no-store` headers by `server.ts`). Used by Settings -> "Check for updates".
 */
export interface AppVersionManifest {
  version: string;
  builtAt: string | null;
}

export type AppVersionComparison = 'up-to-date' | 'update-available';

/**
 * Safely parses `/version.json` from the live deployment. Returns null if the
 * response is malformed or missing a non-empty version string.
 */
export function parseVersionManifest(raw: unknown): AppVersionManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { version?: unknown; builtAt?: unknown };
  if (typeof candidate.version !== 'string') return null;
  const version = candidate.version.trim();
  if (!version) return null;
  const builtAt =
    typeof candidate.builtAt === 'string' && candidate.builtAt.trim()
      ? candidate.builtAt.trim()
      : null;
  return { version, builtAt };
}

/**
 * Compares the currently running client version against the live deployment version.
 * Because builds use unique `YYYYMMDD-<hash>` stamps, any trimmed mismatch indicates
 * a different deployment is live and should be offered to the user.
 */
export function compareAppVersions(
  currentVersion: string,
  remoteVersion: string
): AppVersionComparison {
  const cur = currentVersion.trim();
  const rem = remoteVersion.trim();
  if (!cur || !rem || cur === rem) return 'up-to-date';
  return 'update-available';
}

/**
 * Guards the dashboard "New update ready" pop-up and Settings update indicator against
 * duplicate post-update re-triggers (e.g. a stale waiting Service Worker or newly
 * re-registered SW firing for the exact same build the user just updated to).
 *
 * Rules:
 * - Suppresses immediately during the post-reload cooldown (`hasRecentHandoff === true`).
 * - When `/version.json` returns a valid `remoteVersion` and the client has a real
 *   build version (`!== 'unknown'`), only allows the pop-up when the versions differ.
 * - Falls back to `true` only when `remoteVersion` is unavailable (e.g. offline SW refresh)
 *   or when running without an injected build version.
 *
 * Linked to: `src/main.tsx`, `src/utils/pwaRecovery.ts`, `src/AuthGateAndShell.tsx`,
 * `src/components/SettingsModal.tsx`, and `src/utils/pwaAutoUpdate.test.ts`.
 */
export function shouldShowSwUpdateBanner(params: {
  hasRecentHandoff: boolean;
  currentVersion: string;
  remoteVersion: string | null;
}): boolean {
  if (params.hasRecentHandoff) return false;
  const cur = params.currentVersion.trim();
  const rem = params.remoteVersion?.trim() ?? '';
  if (!rem || !cur || cur === 'unknown') return true;
  return compareAppVersions(cur, rem) === 'update-available';
}

/**
 * Reads the build-time `__APP_VERSION__` constant safely (returns `'unknown'` in
 * non-Vite contexts such as Node unit tests).
 */
export function getCurrentAppVersion(): string {
  try {
    if (typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim()) {
      return __APP_VERSION__.trim();
    }
  } catch {
    // Fallback for environments where Vite globals are not injected
  }
  return 'unknown';
}

/**
 * Reads the build-time `__APP_BUILT_AT__` ISO timestamp safely.
 */
export function getCurrentAppBuiltAt(): string | null {
  try {
    if (typeof __APP_BUILT_AT__ === 'string' && __APP_BUILT_AT__.trim()) {
      return __APP_BUILT_AT__.trim();
    }
  } catch {
    // Fallback for environments where Vite globals are not injected
  }
  return null;
}

/**
 * Formats an ISO build timestamp into a concise, readable local date/time string
 * for the Settings -> "Check for updates" status row.
 */
export function formatBuiltAtLabel(builtAt: string | null | undefined): string {
  if (!builtAt) return '';
  const date = new Date(builtAt);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return builtAt.slice(0, 16).replace('T', ' ');
  }
}
