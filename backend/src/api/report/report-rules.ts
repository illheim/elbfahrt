/**
 * Reports ("Melden") — App Store guideline 1.2 requires "a mechanism to report
 * offensive content and timely responses to concerns". Pure rules, tested.
 */

export const REPORT_TARGETS = ['ride', 'ride_request', 'user'] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const REPORT_REASONS = {
  inappropriate: 'Unangemessener Inhalt',
  harassment: 'Belästigung oder Beleidigung',
  spam_fraud: 'Spam oder Betrug',
  safety: 'Sicherheitsbedenken',
  other: 'Sonstiges',
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;

export const REPORT_MAX_CHARS = 500;

export interface CleanReport {
  target_type: ReportTarget;
  target_document_id: string | null; // ride / Gesuch documentId; null for a user
  target_user_id: number | null; // the reported user, when the target IS a user
  reason: ReportReason;
  comment: string | null;
}

export function cleanReport(input: Record<string, unknown>): CleanReport | string {
  const type = input.target_type;
  if (typeof type !== 'string' || !(REPORT_TARGETS as readonly string[]).includes(type)) {
    return 'invalid_target';
  }
  const reason = input.reason;
  if (typeof reason !== 'string' || !(reason in REPORT_REASONS)) return 'invalid_reason';

  let docId: string | null = null;
  let userId: number | null = null;
  if (type === 'user') {
    const n = Number(input.target_user_id);
    if (!Number.isInteger(n) || n <= 0) return 'invalid_target';
    userId = n;
  } else {
    const d = input.target_document_id;
    if (typeof d !== 'string' || !/^[a-z0-9]{10,64}$/i.test(d)) return 'invalid_target';
    docId = d;
  }

  const raw = typeof input.comment === 'string' ? input.comment.trim() : '';
  if (raw.length > REPORT_MAX_CHARS) return 'comment_too_long';
  // "Sonstiges" needs a word of explanation; the others are clear on their own.
  if (reason === 'other' && !raw) return 'comment_required';

  return {
    target_type: type as ReportTarget,
    target_document_id: docId,
    target_user_id: userId,
    reason: reason as ReportReason,
    comment: raw || null,
  };
}

const TARGET_LABEL: Record<ReportTarget, string> = {
  ride: 'Fahrt (Angebot)',
  ride_request: 'Gesuch',
  user: 'Nutzer:in',
};

export function buildReportEmail(
  r: CleanReport,
  ctx: {
    reportId: number;
    reporter: { first_name?: string | null; last_name?: string | null; email?: string | null };
    reported: { id: number; first_name?: string | null; last_name?: string | null; email?: string | null } | null;
    targetSummary: string | null; // e.g. "Hunden → Winsen, 07.10. 08:00"
    adminUrl: string | null;
  }
): { subject: string; text: string } {
  const name = (p: { first_name?: string | null; last_name?: string | null } | null) =>
    p ? [p.first_name, p.last_name].filter(Boolean).join(' ') || 'ohne Namen' : 'unbekannt';
  const subject = `Meldung: ${REPORT_REASONS[r.reason]} (${TARGET_LABEL[r.target_type]})`;
  const text =
    `Neue Meldung in elb-fahrt.de (Nr. ${ctx.reportId})\n\n` +
    `Gemeldet: ${TARGET_LABEL[r.target_type]}` +
    (ctx.targetSummary ? ` – ${ctx.targetSummary}` : '') +
    `\nGrund: ${REPORT_REASONS[r.reason]}\n` +
    `Betroffene:r Nutzer:in: ${name(ctx.reported)}` +
    (ctx.reported ? ` (ID ${ctx.reported.id}${ctx.reported.email ? `, ${ctx.reported.email}` : ''})` : '') +
    `\nGemeldet von: ${name(ctx.reporter)}${ctx.reporter.email ? ` <${ctx.reporter.email}>` : ''}\n` +
    (r.comment ? `\nKommentar:\n${r.comment}\n` : '') +
    `\nBitte zeitnah prüfen. Im Strapi-Admin unter „Meldung“ lässt sich der Status ` +
    `setzen; ein Angebot oder Gesuch kann dort deaktiviert, ein Konto gesperrt werden.` +
    (ctx.adminUrl ? `\n${ctx.adminUrl}` : '');
  return { subject, text };
}
