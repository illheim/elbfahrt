import { describe, it, expect } from 'vitest';
import { cleanReport, buildReportEmail } from './report-rules';

describe('cleanReport', () => {
  it('accepts a ride report with a documentId', () => {
    expect(cleanReport({ target_type: 'ride', target_document_id: 'sosy472ifxcoj0rj2dzbyj80', reason: 'safety' }))
      .toMatchObject({ target_type: 'ride', target_user_id: null, reason: 'safety', comment: null });
  });
  it('accepts a user report with a numeric id, ignoring any documentId', () => {
    expect(cleanReport({ target_type: 'user', target_user_id: '7', reason: 'harassment' }))
      .toMatchObject({ target_type: 'user', target_user_id: 7, target_document_id: null });
  });
  it('rejects unknown targets, reasons and malformed ids', () => {
    expect(cleanReport({ target_type: 'booking', reason: 'other' })).toBe('invalid_target');
    expect(cleanReport({ target_type: 'ride', target_document_id: 'x', reason: 'safety' })).toBe('invalid_target');
    expect(cleanReport({ target_type: 'ride', target_document_id: '../etc/passwd', reason: 'safety' })).toBe('invalid_target');
    expect(cleanReport({ target_type: 'user', target_user_id: -1, reason: 'safety' })).toBe('invalid_target');
    expect(cleanReport({ target_type: 'user', target_user_id: 3, reason: 'rude' })).toBe('invalid_reason');
  });
  it('"Sonstiges" needs a comment; comments max 500 chars', () => {
    expect(cleanReport({ target_type: 'user', target_user_id: 3, reason: 'other' })).toBe('comment_required');
    expect(cleanReport({ target_type: 'user', target_user_id: 3, reason: 'spam_fraud', comment: 'a'.repeat(501) }))
      .toBe('comment_too_long');
  });
});

describe('buildReportEmail', () => {
  it('names reason, target, both people and the trip', () => {
    const r = cleanReport({ target_type: 'ride', target_document_id: 'sosy472ifxcoj0rj2dzbyj80', reason: 'harassment', comment: 'Hat mich beschimpft.' });
    if (typeof r === 'string') throw new Error(r);
    const m = buildReportEmail(r, {
      reportId: 12,
      reporter: { first_name: 'Viola', email: 'v@example.org' },
      reported: { id: 3, first_name: 'Gordon', email: 'g@example.org' },
      targetSummary: 'Rottorf → REWE, 11.11. 08:05',
      adminUrl: null,
    });
    expect(m.subject).toBe('Meldung: Belästigung oder Beleidigung (Fahrt (Angebot))');
    expect(m.text).toContain('Rottorf → REWE, 11.11. 08:05');
    expect(m.text).toContain('Gordon (ID 3, g@example.org)');
    expect(m.text).toContain('Gemeldet von: Viola <v@example.org>');
    expect(m.text).toContain('Hat mich beschimpft.');
  });
});
