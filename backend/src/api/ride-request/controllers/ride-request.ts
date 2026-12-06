/**
 * Ride-request controller — write-path guards (PLAN.md M3 hardening).
 *
 * A RideRequest is a passenger's public "I need a lift" post. The default
 * controller would let a caller create one under someone else's name or edit
 * anyone's request, so we enforce:
 *
 *   create → caller must be signed in; `passenger` is forced to the caller.
 *   update → caller must own the request; `passenger` can't be reassigned.
 *   delete → caller must own the request.
 */

import { factories } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { SAFE_USER_FIELDS, attachSafeUser } from '../../../utils/safe-user';
import { cappedRecurrenceUntil } from '../../../utils/recurrence';
import { upcomingFilter } from '../../../utils/expiry';
import { blockedUserIds } from '../../../utils/blocks';
import { findObjectionable } from '../../../utils/content-filter';

/** Refuse notes with objectionable words (guideline 1.2), naming no word. */
function assertCleanNotes(data: any) {
  if (data && typeof data.notes === 'string' && findObjectionable(data.notes)) {
    throw new ValidationError('Notes contain words that are not allowed.', { reason: 'objectionable' });
  }
}

import {
  GESUCH_CONTACT_ENABLED,
  gesuchContact,
  isApprovedDriver,
} from '../ride-request-rules';

const { ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } = errors;

// Read endpoints REPLACE the client's populate so `passenger` PII can't be
// widened via ?populate.
// `id` is explicit: Strapi drops it when `fields` is set, and the block check
// (and the client's "is this mine") needs it.
const READ_POPULATE = { passenger: { fields: ['id', ...SAFE_USER_FIELDS] } } as const;

/** Load the request by documentId and assert the caller is its passenger. */
async function assertRequestOwner(strapi: any, ctx: any) {
  const user = ctx.state.user;
  if (!user) throw new UnauthorizedError('You must be signed in.');

  const request = await strapi.documents('api::ride-request.ride-request').findOne({
    documentId: ctx.params.id,
    populate: { passenger: { fields: ['id'] } },
  });
  if (!request) throw new NotFoundError('Ride request not found.');
  if (request.passenger?.id !== user.id) {
    throw new ForbiddenError('You can only modify your own ride requests.');
  }
}

export default factories.createCoreController(
  'api::ride-request.ride-request',
  ({ strapi }) => ({
    async find(ctx) {
      const user = ctx.state.user;
      ctx.query = { ...ctx.query, populate: READ_POPULATE };
      // Overview shows OTHER people's Gesuche; the caller's own live under "Meine
      // Fahrten". Can't filter super.find by the `passenger` relation, so exclude
      // the caller's own by documentId (looked up via the document service).
      // Gesuche that are already over (Lfd 7) are never listed.
      const scope: object[] = [upcomingFilter(new Date())];
      if (user) {
        const own = await strapi
          .documents('api::ride-request.ride-request')
          .findMany({ filters: { passenger: { id: user.id } }, fields: ['id'] });
        const hidden = own.map((r: any) => r.documentId).filter(Boolean);
        // Gesuche of anyone the caller blocked or is blocked by (guideline 1.2).
        const blocked = [...(await blockedUserIds(strapi, user.id))];
        if (blocked.length > 0) {
          const theirs = await strapi.db.query('api::ride-request.ride-request').findMany({
            where: { passenger: { id: { $in: blocked } } },
            select: ['documentId'],
          });
          for (const r of theirs) if (r.documentId) hidden.push(r.documentId);
        }
        if (hidden.length > 0) scope.push({ documentId: { $notIn: hidden } });
      }
      ctx.query.filters = { $and: ctx.query.filters ? [ctx.query.filters, ...scope] : scope };
      const response: any = await super.find(ctx);
      await attachSafeUser(strapi, 'api::ride-request.ride-request', 'passenger', response?.data ?? []);
      return response;
    },

    async findOne(ctx) {
      ctx.query = { ...ctx.query, populate: READ_POPULATE };
      const response = await super.findOne(ctx);

      // Blocked pair → as if it weren't there (no contact reveal either).
      // Owner looked up directly, independent of what the response carries.
      const viewer = ctx.state.user;
      const rowId = (response as any)?.data?.id;
      if (viewer && rowId != null) {
        const row = await strapi.db.query('api::ride-request.ride-request').findOne({
          where: { id: rowId },
          populate: { passenger: { select: ['id'] } },
        });
        const ownerId = row?.passenger?.id;
        if (ownerId != null && (await blockedUserIds(strapi, viewer.id)).has(ownerId)) {
          throw new NotFoundError('Ride request not found.');
        }
      }

      // A Gesuch is an invitation to be contacted, but only an approved driver
      // — the person who can actually give the ride — gets the number. The list
      // (find) never carries it; this single-item read reveals it on demand.
      if (
        GESUCH_CONTACT_ENABLED &&
        isApprovedDriver(ctx.state.user) &&
        (response as any)?.data
      ) {
        const full = await strapi
          .documents('api::ride-request.ride-request')
          .findOne({
            documentId: ctx.params.id,
            populate: {
              passenger: {
                fields: [
                  'first_name',
                  'last_name',
                  'mobile',
                  'date_of_birth',
                  'parent_first_name',
                  'parent_last_name',
                  'parent_mobile',
                ],
              },
            },
          });
        const contact = gesuchContact((full as any)?.passenger);
        if (contact) (response as any).data.contact = contact;
      }

      if ((response as any)?.data) {
        await attachSafeUser(strapi, 'api::ride-request.ride-request', 'passenger', [
          (response as any).data,
        ]);
      }
      return response;
    },

    async create(ctx) {
      const user = ctx.state.user;
      if (!user) throw new UnauthorizedError('You must be signed in to post a ride request.');

      // User relations can't be set via content-API input ("Invalid key
      // passenger"); validate/sanitize client fields, then attach passenger
      // through the service.
      const data = ctx.request.body?.data ?? {};
      assertCleanNotes(data);
      await this.validateInput(data, ctx);
      const sanitized = (await this.sanitizeInput(data, ctx)) as Record<string, unknown>;

      // Bound an open-ended recurring series so nothing recurs forever (N5).
      sanitized.recurrence_until = cappedRecurrenceUntil(
        sanitized.recurrence as string | undefined,
        sanitized.departure_at as string | undefined,
        sanitized.recurrence_until as string | null | undefined
      );

      const entity = await strapi.service('api::ride-request.ride-request').create({
        data: { ...sanitized, passenger: user.id },
      });

      const sanitizedEntity = await this.sanitizeOutput(entity, ctx);
      ctx.status = 201;
      return this.transformResponse(sanitizedEntity);
    },

    async update(ctx) {
      await assertRequestOwner(strapi, ctx);
      if (ctx.request.body?.data) delete ctx.request.body.data.passenger;
      assertCleanNotes(ctx.request.body?.data);
      return super.update(ctx);
    },

    async delete(ctx) {
      await assertRequestOwner(strapi, ctx);
      return super.delete(ctx);
    },
  })
);
