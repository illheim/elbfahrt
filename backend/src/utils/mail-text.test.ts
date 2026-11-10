import { describe, it, expect } from 'vitest';
import { htmlToText, withPlainText } from './mail-text';

// Shape of the current confirmation template (from a real mail, 10.11.)
const CONFIRM = `<p>Moin,</p>

<p>schön, dass Sie sich bei <u>elb-fahrt.de</u> registriert haben.</p>

<p>Um Fahrten einzustellen, klicken Sie bitte:</p>

<p><a href="https://api.elb-fahrt.de/api/auth/email-confirmation?confirmation=abc">E-Mail-Adresse bestätigen</a></p>`;

describe('htmlToText', () => {
  it('drops tags, keeps paragraphs, turns links into "label: url"', () => {
    expect(htmlToText(CONFIRM)).toBe(
      'Moin,\n\nschön, dass Sie sich bei elb-fahrt.de registriert haben.\n\n' +
        'Um Fahrten einzustellen, klicken Sie bitte:\n\n' +
        'E-Mail-Adresse bestätigen: https://api.elb-fahrt.de/api/auth/email-confirmation?confirmation=abc'
    );
  });
  it('keeps a bare URL link as just the URL and decodes entities', () => {
    expect(htmlToText('<p><a href="https://x.de/a?b=1&amp;c=2">https://x.de/a?b=1&amp;c=2</a></p>')).toBe(
      'https://x.de/a?b=1&c=2'
    );
    expect(htmlToText('A &amp; B<br>C')).toBe('A & B\nC');
  });
});

describe('withPlainText', () => {
  it('replaces an HTML "text" part (what Strapi sends)', () => {
    const out = withPlainText({ to: 'a@b.de', html: CONFIRM, text: CONFIRM });
    expect(out.text).not.toMatch(/<p>/);
    expect(out.html).toBe(CONFIRM);
    expect(out.to).toBe('a@b.de');
  });
  it('fills a missing text part', () => {
    expect(withPlainText({ html: '<p>Hallo</p>' }).text).toBe('Hallo');
  });
  it('leaves a proper text part alone', () => {
    const opts = { html: '<p>Hallo</p>', text: 'Hallo, Welt' };
    expect(withPlainText(opts)).toBe(opts);
  });
});
