/**
 * Single source of truth for the application version.
 *
 * `__APP_VERSION__` is injected at build time from package.json by
 * vite.config.ts, so the UI can never drift from the published package again.
 */
declare const __APP_VERSION__: string;

export const APP_VERSION: string =
  typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';

export const APP_NAME = 'Nexus IDE';
