/**
 * Feedback controller — create only (routes/feedback.ts exposes nothing else).
 * Reading, triage and export happen in the Strapi admin panel.
 *
 *   - caller must be signed in; `user` is forced to the caller
 *   - area/section/detail must come from the Feedbackbogen tree
 *   - comment 1…500 characters
 *   - each entry is also mailed to FEEDBACK_EMAIL (server .env, deliberately
 *     not in the code) with the sender as reply-to — fire-and-forget, never
 *     blocks the save; unset → saved in the admin only
 *
 * Kill switch: FEEDBACK_ENABLED=false rejects new feedback.
 */

import { factories } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { buildFeedbackEmail, cleanFeedback } from '../feedback-rules';

const { ForbiddenError, UnauthorizedError, ValidationError } = errors;

export default factories.createCoreController('api::feedback.feedback', ({ strapi }) => ({
  async create(ctx) {
    const user = ctx.state.user;
    if (!user) throw new UnauthorizedError('You must be signed in to send feedback.');
    if (process.env.FEEDBACK_ENABLED === 'false') {
      throw new ForbiddenError('Feedback is closed.');
    }

    const clean = cleanFeedback(ctx.request.body?.data ?? {});
    if (typeof clean === 'string') {
      throw new ValidationError('Invalid feedback.', { reason: clean });
    }

    const entity = await strapi.db.query('api::feedback.feedback').create({
      data: { ...clean, user: user.id, status: 'neu' },
    });

    const to = process.env.FEEDBACK_EMAIL;
    if (!to) {
      strapi.log.info(`[feedback] entry ${entity.id} saved (FEEDBACK_EMAIL unset, no mail).`);
      ctx.status = 201;
      return { data: { id: entity.id } };
    }
    const mail = buildFeedbackEmail(clean, user);
    void strapi
      .plugin('email')
      .service('email')
      .send({ to, ...(user.email ? { replyTo: user.email } : {}), ...mail })
      .then(() => strapi.log.info(`[feedback] entry ${entity.id} saved and mailed.`))
      .catch((err: unknown) =>
        strapi.log.error(`[feedback] entry ${entity.id} saved, mail failed: ${err}`)
      );

    ctx.status = 201;
    return { data: { id: entity.id } };
  },
}));
