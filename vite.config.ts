/**
 * Vite build & PWA configuration for WinterArc.
 *
 * Key links (do not break during code cleaning):
 * - Injects `__APP_ICON_VERSION__` (SHA-256 hash of `public/` icon files) for cache-busted icons.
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

export default defineConfig(() => {
  const iconVersion = computeIconVersionHash();

  return {
    define: {
      __APP_ICON_VERSION__: JSON.stringify(iconVersion),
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
          importScripts: ['/push-sw.js'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/assets\//],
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
