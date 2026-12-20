export const PWA_UPDATE_STORAGE_KEY = 'winterarc_pwa_update_handoff_v1';
export const PWA_RELOAD_COOLDOWN_MS = 15_000;
export const PWA_RESUME_CHECK_THROTTLE_MS = 5 * 60 * 1000;
export const PWA_INTRO_RELOAD_WINDOW_MS = 3_400;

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

export function shouldTriggerIntroUpdateReload(params: {
  hadControllerAtBoot: boolean;
  introWindowOpen: boolean;
  nowMs?: number;
  storage?: StorageLike | null;
}): boolean {
  if (!params.hadControllerAtBoot) return false;
  if (!params.introWindowOpen) return false;
  return canReloadForPwaUpdate(params.nowMs, params.storage);
}

export function shouldCheckUpdateOnResume(
  lastCheckMs: number,
  nowMs: number = Date.now()
): boolean {
  return nowMs - lastCheckMs >= PWA_RESUME_CHECK_THROTTLE_MS;
}

// Runtime intro-window coordination flag between main.tsx and WinterArcIntro
let introWindowOpen = true;

export function isIntroUpdateWindowOpen(): boolean {
  return introWindowOpen;
}

export function closeIntroUpdateWindow(): void {
  introWindowOpen = false;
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

