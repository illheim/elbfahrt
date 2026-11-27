import type { MetadataRoute } from 'next';

/**
 * Web app manifest — makes elb-fahrt.de installable ("Zum Startbildschirm")
 * and is the basis for the store apps (Capacitor uses the same icons).
 * Served by Next at /manifest.webmanifest and linked automatically.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'elb-fahrt.de – Mitfahren in der Elbmarsch',
    short_name: 'elb-fahrt',
    description:
      'Mitfahrgelegenheiten in Drage und der Elbmarsch: Fahrten anbieten, Mitfahrten suchen.',
    lang: 'de',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f3f5f1',
    theme_color: '#ffffff',
    categories: ['travel', 'navigation'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
