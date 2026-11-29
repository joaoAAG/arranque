import { registerSW } from 'virtual:pwa-register';

/** Registers the service worker; new versions activate on next launch. */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  registerSW({ immediate: true });
}
