/**
 * Vite build & PWA configuration for WinterArc.
 *
 * Key links (do not break during code cleaning):
 * - Injects `__APP_ICON_VERSION__` (SHA-256 hash of `public/` icon files) for cache-busted icons.
 * - Injects `__APP_VERSION__` and `__APP_BUILT_AT__` and emits `dist/version.json` (excluded from
 *   Workbox precache) so Settings -> "Check for updates" can compare the running client against
 *   the currently deployed build without waiting for the background SW popup.
 * - Configures `vite-plugin-pwa` in `prompt` mode (`skipWaiting: false`) so active workouts
 *   never auto-reload mid-set; `src/main.tsx` listens for `onNeedRefresh` and dispatches
 *   `winterarc:sw-update-ready` to the app shell.
 * - Workbox `importScripts: ['/push-sw.js']` bundles push handling from `public/push-sw.js`.
 * - Custom `copy-unbundled-src-assets` plugin copies `src/assets` into `dist/src/assets` on build.
 * - Dev HMR respects `DISABLE_HMR=true` inside the AI Studio preview environment.
 */
import crypto from 'crypto';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function computeIconVersionHash(): string {
  const hash = crypto.createHash('sha256');
  const iconFiles = [
    'public/pwa-192x192.png',
    'public/pwa-512x512.png',
    'public/pwa-maskable-192x192.png',
    'public/pwa-maskable-512x512.png',
    'public/apple-touch-icon.png',
    'public/favicon.ico',
    'public/icon.svg',
  ];
  for (const relPath of iconFiles) {
    const absPath = path.resolve(__dirname, relPath);
    if (fs.existsSync(absPath)) {
      hash.update(relPath);
      hash.update(fs.readFileSync(absPath));
    }
  }
  return hash.digest('hex').slice(0, 10);
}

/**
 * Computes a unique, human-readable build stamp (`YYYYMMDD-<hash>`) for every production
 * build so Settings -> "Check for updates" reliably detects any newly deployed version.
 * Link: consumed by `src/vite-env.d.ts`, `src/utils/pwaAutoUpdate.ts`, `src/utils/pwaRecovery.ts`,
 * and `src/components/SettingsModal.tsx`.
 */
function computeAppBuildInfo(iconVersion: string, command: 'build' | 'serve'): {
  version: string;
  builtAt: string;
} {
  const now = new Date();
  const builtAt = now.toISOString();
  if (command === 'serve') {
    // Stable label during a dev server session so dev mode matches its own /version.json cleanly.
    const day = builtAt.slice(0, 10).replace(/-/g, '');
    return { version: `${day}-dev-${iconVersion.slice(0, 6)}`, builtAt };
  }
  const day = builtAt.slice(0, 10).replace(/-/g, '');
  const hash = crypto
    .createHash('sha256')
    .update(iconVersion)
    .update(builtAt)
    .update(String(Math.random()))
    .digest('hex')
    .slice(0, 8);
  return { version: `${day}-${hash}`, builtAt };
}

export default defineConfig(({ command }) => {
  const iconVersion = computeIconVersionHash();
  const buildInfo = computeAppBuildInfo(iconVersion, command);

  return {
    define: {
      __APP_ICON_VERSION__: JSON.stringify(iconVersion),
      __APP_VERSION__: JSON.stringify(buildInfo.version),
      __APP_BUILT_AT__: JSON.stringify(buildInfo.builtAt),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        useCredentials: true,
        includeAssets: [],
        manifest: {
          id: '/',
          name: 'WinterArc',
          short_name: 'WinterArc',
          description: 'Minimal, warm personal gym, nutrition, hydration, sleep, and progress tracker.',
          theme_color: '#FAF8F5',
          background_color: '#FAF8F5',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          // Never precache version.json so manual update checks always read the live deployment manifest.
          globIgnores: ['**/version.json'],
          importScripts: ['/push-sw.js'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/assets\//, /^\/version\.json$/],
          cleanupOutdatedCaches: true,
          skipWaiting: false,
          clientsClaim: true,
          ignoreURLParametersMatching: [/^v$/, /^_wa_r$/],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        },
        devOptions: {
          enabled: false,
          type: 'module',
          suppressWarnings: true,
        },
      }),
      {
        name: 'winterarc-version-manifest',
        configureServer(server) {
          // Serve live matching /version.json in dev so Settings -> "Check for updates" works locally too.
          server.middlewares.use('/version.json', (_req, res) => {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.end(JSON.stringify(buildInfo));
          });
        },
        apply: undefined,
        closeBundle(error?: Error): void {
          if (error || command !== 'build') {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          if (fs.existsSync(distDir)) {
            // Emit dist/version.json with no-cache headers enforced by server.ts & src/utils/pwaAutoUpdate.ts.
            fs.writeFileSync(
              path.join(distDir, 'version.json'),
              JSON.stringify(buildInfo, null, 2),
              'utf8'
            );
          }
        },
      },
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      // Split heavy vendor libraries into long-lived cacheable chunks so updates to app code
      // (WorkoutTab, GymDataContext, BodyTab) never force users to re-download Firebase/Recharts/Motion.
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/firebase/') || id.includes('/@firebase/')) return 'vendor-firebase';
            // (Removed vendor-recharts chunk after replacing Recharts in BodyTab.tsx with zero-dep SVG.)
            if (id.includes('/motion/') || id.includes('/framer-motion/')) return 'vendor-motion';
            if (id.includes('/lucide-react/')) return 'vendor-icons';
            if (id.includes('/react-dom/') || id.includes('/react/')) return 'vendor-react';
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      allowedHosts: true as const,
    },
  };
});
