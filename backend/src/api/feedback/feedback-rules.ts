/**
 * Beta feedback — the in-app Feedbackbogen. Pure rules, unit-tested.
 *
 * The area tree mirrors the Feedbackbogen's three levels ("1./2./3. Ebene"),
 * plus the screens added since (ride page, e-mails) and "Sonstiges". The
 * frontend has the same tree in lib/feedback.ts — keep both in step.
 */

export const FEEDBACK_AREAS: Record<string, Record<string, string[]>> = {
  'Übersicht': {
    Angebote: ['Liste', 'Karte', 'Filter'],
    Gesuche: ['Liste', 'Karte', 'Filter'],
  },
  'Fahrt ansehen & buchen': {},
  'Meine Fahrten': {
    'Als Mitfahrer:in': ['Buchungen', 'Gesuche', 'Gesuch aufgeben'],
    'Als Fahrer:in': ['Angebote', 'Fahrt anbieten'],
  },
  'E-Mails': {},
  Profil: {},
  'Impressum, Datenschutz, Mitmachen': {},
  Sonstiges: {},
};

export const FEEDBACK_MAX_CHARS = 500;

export interface FeedbackInput {
  area?: unknown;
  section?: unknown;
  detail?: unknown;
  comment?: unknown;
  page?: unknown;
  browser?: unknown;
}

export interface CleanFeedback {
  area: string;
  section: string | null;
  detail: string | null;
  comment: string;
  page: string | null;
  browser: string | null;
}

const str = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
};

/**
 * Validate and normalise a submission. Returns the clean record, or a short
 * reason string when it can't be accepted.
 */
export function cleanFeedback(input: FeedbackInput): CleanFeedback | string {
  const area = str(input.area, 100);
  if (!area || !(area in FEEDBACK_AREAS)) return 'invalid_area';

  const sections = FEEDBACK_AREAS[area];
  const section = str(input.section, 100);
  if (section && !(section in sections)) return 'invalid_section';

  const detail = str(input.detail, 100);
  if (detail && (!section || !sections[section].includes(detail))) return 'invalid_detail';

  const comment = typeof input.comment === 'string' ? input.comment.trim() : '';
  if (!comment) return 'empty_comment';
  if (comment.length > FEEDBACK_MAX_CHARS) return 'comment_too_long';

  return {
    area,
    section,
    detail,
    comment,
    page: str(input.page, 200),
    browser: str(input.browser, 300),
  };
}

/** "Übersicht › Angebote › Liste" */
export function feedbackPath(f: { area: string; section?: string | null; detail?: string | null }): string {
  return [f.area, f.section, f.detail].filter(Boolean).join(' › ');
}

/** Plain-text mail to the beta team. */
export function buildFeedbackEmail(
  f: CleanFeedback,
  from: { first_name?: string | null; last_name?: string | null; email?: string | null }
): { subject: string; text: string } {
  const who =
    [from.first_name, from.last_name].filter(Boolean).join(' ') || 'Unbekannt';
  const subject = `Beta-Feedback: ${feedbackPath(f)}`;
  const text =
    `Neues Feedback aus der App\n\n` +
    `Bereich: ${feedbackPath(f)}\n` +
    `Von: ${who}${from.email ? ` <${from.email}>` : ''}\n` +
    (f.page ? `Seite: ${f.page}\n` : '') +
    (f.browser ? `Browser: ${f.browser}\n` : '') +
    `\n${f.comment}\n\n` +
    `Antworten Sie direkt auf diese E-Mail, um nachzufragen. Alle Einträge ` +
    `stehen auch im Strapi-Admin unter „Feedback“.`;
  return { subject, text };
}
