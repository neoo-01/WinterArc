/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/**
 * @file src/vite-env.d.ts
 * Global Vite & PWA ambient type declarations.
 * `__APP_ICON_VERSION__`, `__APP_VERSION__`, and `__APP_BUILT_AT__` are injected
 * at build time by `vite.config.ts` (`define`).
 */
declare const __APP_ICON_VERSION__: string;
declare const __APP_VERSION__: string;
declare const __APP_BUILT_AT__: string;
