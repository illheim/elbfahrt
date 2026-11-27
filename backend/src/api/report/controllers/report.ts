/**
 * Report controller — create only. The reported user is resolved on the
 * server (never taken from the client for rides/Gesuche), you can't report
 * yourself, and a repeat report of the same target by the same person is
 * accepted silently without a second row or mail.
 *
 * Mail goes to REPORT_EMAIL, else FEEDBACK_EMAIL (server .env). Unset →
 * stored only. Kill switch: none — reporting must always work.
 */

import { factories } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { buildReportEmail, cleanReport } from '../report-rules';

const { NotFoundError, UnauthorizedError, ValidationError } = errors;

const PARTY = ['id', 'first_name', 'last_name', 'email'] as const;

function fmtWhen(iso: string): string {
  return new Date(iso).toLocaleString('de-DE', {
    timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
}

export default factories.createCoreController('api::report.report', ({ strapi }) => ({
  async create(ctx) {
    const user = ctx.state.user;
    if (!user) throw new UnauthorizedError('You must be signed in to report.');

    const clean = cleanReport(ctx.request.body?.data ?? {});
    if (typeof clean === 'string') throw new ValidationError('Invalid report.', { reason: clean });

    // Resolve the target and whose it is.
    let reportedId: number | null = null;
    let summary: string | null = null;
    if (clean.target_type === 'user') {
      reportedId = clean.target_user_id;
    } else {
      const uid = clean.target_type === 'ride' ? 'api::ride.ride' : 'api::ride-request.ride-request';
      const owner = clean.target_type === 'ride' ? 'driver' : 'passenger';
      const row = await strapi.db.query(uid).findOne({
        where: { documentId: clean.target_document_id },
        populate: { [owner]: { select: ['id'] } },
      });
      if (!row) throw new NotFoundError('Not found.');
      reportedId = row[owner]?.id ?? null;
      summary = `${row.origin_address} → ${row.destination_address}, ${fmtWhen(row.departure_at)}`;
    }
    const reported = reportedId
      ? await strapi.db.query('plugin::users-permissions.user').findOne({
          where: { id: reportedId },
          select: [...PARTY],
        })
      : null;
    if (clean.target_type === 'user' && !reported) throw new NotFoundError('Not found.');
    if (reported?.id === user.id) {
      throw new ValidationError('You cannot report yourself.', { reason: 'self' });
    }

    // Same person, same target, still open → accept once.
    const dupeWhere: Record<string, unknown> = {
      reporter: user.id,
      target_type: clean.target_type,
      status: { $in: ['neu', 'in Prüfung'] },
    };
    if (clean.target_document_id) dupeWhere.target_document_id = clean.target_document_id;
    else dupeWhere.reported_user = reportedId;
    const existing = await strapi.db.query('api::report.report').findOne({ where: dupeWhere });
    if (existing) {
      ctx.status = 201;
      return { data: { id: existing.id, duplicate: true } };
    }

    const entity = await strapi.db.query('api::report.report').create({
      data: {
        reporter: user.id,
        reported_user: reportedId,
        target_type: clean.target_type,
        target_document_id: clean.target_document_id,
        reason: clean.reason,
        comment: clean.comment,
        status: 'neu',
      },
    });

    const to = process.env.REPORT_EMAIL || process.env.FEEDBACK_EMAIL;
    if (to) {
      const base = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
      const mail = buildReportEmail(clean, {
        reportId: entity.id,
        reporter: user,
        reported,
        targetSummary: summary,
        adminUrl: base ? `${base}/admin/content-manager/collection-types/api::report.report` : null,
      });
      void strapi
        .plugin('email')
        .service('email')
        .send({ to, ...(user.email ? { replyTo: user.email } : {}), ...mail })
        .then(() => strapi.log.info(`[report] ${entity.id} saved and mailed.`))
        .catch((err: unknown) => strapi.log.error(`[report] ${entity.id} saved, mail failed: ${err}`));
    } else {
      strapi.log.warn(`[report] ${entity.id} saved; REPORT_EMAIL/FEEDBACK_EMAIL unset, no mail.`);
    }

    ctx.status = 201;
    return { data: { id: entity.id } };
  },
}));
