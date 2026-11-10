import { describe, it, expect } from 'vitest';
import { cleanFeedback, buildFeedbackEmail, feedbackPath } from './feedback-rules';

const ok = { area: 'Übersicht', section: 'Angebote', detail: 'Filter', comment: '  Filter vergisst die Auswahl.  ' };

describe('cleanFeedback', () => {
  it('accepts a full Feedbackbogen path and trims the comment', () => {
    const c = cleanFeedback(ok);
    expect(c).toMatchObject({ area: 'Übersicht', section: 'Angebote', detail: 'Filter', comment: 'Filter vergisst die Auswahl.' });
  });
  it('accepts a top-level area without sub-levels', () => {
    expect(cleanFeedback({ area: 'E-Mails', comment: 'x' })).toMatchObject({ section: null, detail: null });
  });
  it('rejects paths not in the tree', () => {
    expect(cleanFeedback({ ...ok, area: 'Admin' })).toBe('invalid_area');
    expect(cleanFeedback({ ...ok, section: 'Fahrten' })).toBe('invalid_section');
    expect(cleanFeedback({ ...ok, detail: 'Gesuch aufgeben' })).toBe('invalid_detail');
    expect(cleanFeedback({ area: 'Profil', detail: 'Liste', comment: 'x' })).toBe('invalid_detail');
  });
  it('requires 1…500 characters', () => {
    expect(cleanFeedback({ ...ok, comment: '   ' })).toBe('empty_comment');
    expect(cleanFeedback({ ...ok, comment: 'a'.repeat(500) })).not.toBeTypeOf('string');
    expect(cleanFeedback({ ...ok, comment: 'a'.repeat(501) })).toBe('comment_too_long');
  });
  it('clips page and browser info', () => {
    const c = cleanFeedback({ ...ok, page: '/x'.repeat(200), browser: 'b'.repeat(400) });
    expect(typeof c !== 'string' && c.page!.length).toBe(200);
    expect(typeof c !== 'string' && c.browser!.length).toBe(300);
  });
});

describe('buildFeedbackEmail', () => {
  it('puts the path in the subject and the sender in the body', () => {
    const c = cleanFeedback(ok);
    if (typeof c === 'string') throw new Error(c);
    const m = buildFeedbackEmail(c, { first_name: 'Klaus', last_name: 'K.', email: 'k@example.org' });
    expect(m.subject).toBe('Beta-Feedback: Übersicht › Angebote › Filter');
    expect(m.text).toContain('Von: Klaus K. <k@example.org>');
    expect(m.text).toContain('Filter vergisst die Auswahl.');
  });
  it('feedbackPath skips empty levels', () => {
    expect(feedbackPath({ area: 'Profil', section: null })).toBe('Profil');
  });
});
