'use client';

import { useEffect } from 'react';

/**
 * Registers /sw.js (offline fallback page only — see public/sw.js).
 * Production only: in `next dev` a service worker just gets in the way.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Not fatal: the site works without it, there's just no offline page.
    });
  }, []);
  return null;
}
