/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/**
 * @file src/vite-env.d.ts
 * Global Vite & PWA ambient type declarations.
 * `__APP_ICON_VERSION__` is injected at build time by `vite.config.ts` (`define`).
 */
declare const __APP_ICON_VERSION__: string;
