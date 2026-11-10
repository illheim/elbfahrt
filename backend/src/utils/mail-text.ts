/**
 * Plain-text part for outgoing mails.
 *
 * Strapi's users-permissions plugin (email confirmation, password reset) sends
 * its HTML template as BOTH the HTML and the text part, so the text part is
 * full of <p> tags — a classic spam signal that pushed the confirmation mail
 * into Gmail's spam folder. withPlainText() derives a real text part from the
 * HTML whenever the text is missing or contains markup. Mails that already
 * have a proper text part (our booking/match/feedback mails) pass unchanged.
 */

const ENTITIES: Record<string, string> = {
  '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ',
};

/** Turn simple mail HTML into readable plain text; links become "text: url". */
export function htmlToText(html: string): string {
  let s = html.replace(/\r\n?/g, '\n');
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
  s = s.replace(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, label: string) => {
    const text = label.replace(/<[^>]+>/g, '').trim();
    return !text || text === href ? href : `${text}: ${href}`;
  });
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<li\b[^>]*>/gi, '\n- ');
  s = s.replace(/<\/(p|div|h[1-6]|ul|ol|tr|table)>/gi, '\n\n');
  s = s.replace(/<[^>]+>/g, '');
  s = s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (e) => ENTITIES[e] ?? e);
  return s
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const looksLikeHtml = (s: string) => /<\/?[a-z][^>]*>/i.test(s);

export interface MailOptions {
  html?: string;
  text?: string;
  [key: string]: unknown;
}

export function withPlainText<T extends MailOptions>(opts: T): T {
  if (!opts?.html) return opts;
  if (opts.text && !looksLikeHtml(opts.text)) return opts;
  return { ...opts, text: htmlToText(opts.html) };
}

/**
 * Patch the email plugin's send() once at startup so every mail — including
 * those sent by Strapi's own plugins — gets a proper text part.
 */
export function installPlainTextMail(strapi: any): void {
  const svc = strapi.plugin('email')?.service('email');
  if (!svc || svc.__plainTextInstalled) return;
  const original = svc.send.bind(svc);
  svc.send = (opts: MailOptions) => original(withPlainText(opts));
  svc.__plainTextInstalled = true;
}
