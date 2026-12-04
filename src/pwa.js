/**
 * pwa.js — service-worker registration, "Install app" prompt and online/offline status.
 * The service worker is only registered in production builds (Vite dev serves modules that
 * should never be cached). Browsers require HTTPS or localhost for service workers.
 */
import { useEffect, useState } from 'react';

let deferredPrompt = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn(!!deferredPrompt));

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // show our own button instead of the mini-infobar
    deferredPrompt = e;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        const urls = performance
          .getEntriesByType('resource')
          .map((r) => r.name)
          .filter((u) => u.startsWith(window.location.origin + '/assets/'));
        reg.active && reg.active.postMessage({ type: 'CACHE_URLS', urls });
      })
      .catch(() => {
        /* the app works without a service worker; it just won't open offline */
      });
  });
}

/** [canInstall, promptInstall] — true only where the browser offers installation (Chrome/Edge/Android). */
export function useInstallPrompt() {
  const [can, setCan] = useState(!!deferredPrompt);
  useEffect(() => {
    listeners.add(setCan);
    return () => listeners.delete(setCan);
  }, []);
  const prompt = async () => {
    if (!deferredPrompt) return false;
    const e = deferredPrompt;
    deferredPrompt = null;
    notify();
    e.prompt();
    const choice = await e.userChoice.catch(() => ({ outcome: 'dismissed' }));
    return choice.outcome === 'accepted';
  };
  return [can, prompt];
}

export function useOnline() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}
