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
    'public/pwa-maskable-512x512.png',
    'public/apple-touch-icon.png',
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
  const vQuery = `?v=${iconVersion}`;

  return {
    define: {
      __APP_ICON_VERSION__: JSON.stringify(iconVersion),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['apple-touch-icon.png', 'icon.svg', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: '/',
          name: 'WinterArc',
          short_name: 'WinterArc',
          description: 'Minimal, warm personal gym, nutrition, hydration, sleep, and progress tracker.',
          theme_color: '#1D1A17',
          background_color: '#141210',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: `/pwa-192x192.png${vQuery}`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `/pwa-512x512.png${vQuery}`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `/pwa-maskable-512x512.png${vQuery}`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallback: '/index.html',
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          ignoreURLParametersMatching: [/^v$/],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        },
        devOptions: {
          enabled: false,
        },
      }),
      {
        name: 'version-pwa-icon-links',
        transformIndexHtml: {
          order: 'post',
          handler(html: string) {
            return html
              .replace(/href="\/apple-touch-icon\.png"/g, `href="/apple-touch-icon.png${vQuery}"`)
              .replace(/href="\/pwa-192x192\.png"/g, `href="/pwa-192x192.png${vQuery}"`)
              .replace(/href="\/pwa-512x512\.png"/g, `href="/pwa-512x512.png${vQuery}"`)
              .replace(/href="\/icon\.svg"/g, `href="/icon.svg${vQuery}"`)
              .replace(/href="\/manifest\.webmanifest"/g, `href="/manifest.webmanifest${vQuery}"`);
          },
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
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
