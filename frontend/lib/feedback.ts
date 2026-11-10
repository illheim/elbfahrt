/**
 * Beta feedback — the in-app Feedbackbogen.
 *
 * BETA_FEEDBACK switches the footer and Mitmachen links on or off; set it to
 * false (and rebuild) when the beta ends. The /feedback page itself stays
 * reachable by URL; the backend can close it with FEEDBACK_ENABLED=false.
 *
 * The area tree mirrors backend/src/api/feedback/feedback-rules.ts — keep both
 * in step.
 */

import { api } from './api/client';

export const BETA_FEEDBACK = true;

export const FEEDBACK_MAX_CHARS = 500;

export const FEEDBACK_AREAS: Record<string, Record<string, string[]>> = {
  'Übersicht': {
    Angebote: ['Liste', 'Karte', 'Filter'],
    Gesuche: ['Liste', 'Karte', 'Filter'],
  },
  'Meine Fahrten': {
    'Als Mitfahrer:in': ['Buchungen', 'Gesuche', 'Gesuch aufgeben'],
    'Als Fahrer:in': ['Angebote', 'Fahrt anbieten'],
  },
  'E-Mails': {},
  Profil: {},
  'Impressum, Datenschutz, Mitmachen': {},
  Sonstiges: {},
};

/** Best guess of the area for the page the user came from (`?from=/path`). */
export function areaForPath(path: string): { area: string; section: string; detail: string } {
  const none = { area: '', section: '', detail: '' };
  if (!path) return none;
  if (path === '/') return { ...none, area: 'Übersicht' };
  if (path.startsWith('/rides/new')) {
    return { area: 'Meine Fahrten', section: 'Als Fahrer:in', detail: 'Fahrt anbieten' };
  }
  if (path.startsWith('/requests/new')) {
    return { area: 'Meine Fahrten', section: 'Als Mitfahrer:in', detail: 'Gesuch aufgeben' };
  }
  // A ride's own page is part of the offers in the overview.
  if (path.startsWith('/rides/')) return { area: 'Übersicht', section: 'Angebote', detail: '' };
  if (path.startsWith('/meine-fahrten')) return { ...none, area: 'Meine Fahrten' };
  if (path.startsWith('/mein-profil')) return { ...none, area: 'Profil' };
  if (/^\/(impressum|datenschutz|mitmachen)/.test(path)) {
    return { ...none, area: 'Impressum, Datenschutz, Mitmachen' };
  }
  return none;
}

export interface FeedbackInput {
  area: string;
  section?: string;
  detail?: string;
  comment: string;
  page?: string;
  browser?: string;
}

export async function sendFeedback(input: FeedbackInput): Promise<void> {
  await api('/api/feedbacks', { method: 'POST', body: { data: input } });
}
