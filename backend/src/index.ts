// import type { Core } from '@strapi/strapi';
import { seedDev } from './seed';
import { retirePastTrips } from './utils/cleanup';
import { installPlainTextMail } from './utils/mail-text';

export default {
  /**
   * Runs before the application is initialized.
   * We hook the users-permissions plugin lifecycle for driver validation
   * in src/extensions/users-permissions/strapi-server.ts — nothing extra needed here.
   */
  register(/* { strapi }: { strapi: Core.Strapi } */) {},

  /**
   * Runs after register and after content types are loaded.
   * We use it to seed dev data when SEED=true and we're not in production.
   */
  async bootstrap({ strapi }: { strapi: any }) {
    // Real plain-text part for every mail, incl. Strapi's own confirmation
    // and password-reset mails (their text part was raw HTML → spam folder).
    installPlainTextMail(strapi);

    // Retire trips that ended while the server was down (the nightly job
    // covers the rest). Fire-and-forget so startup isn't held up.
    void retirePastTrips(strapi).catch((err: unknown) =>
      strapi.log.error(`[cleanup] startup run failed: ${err}`)
    );

    if (process.env.NODE_ENV === 'production') return;
    if (process.env.SEED !== 'true') return;
    await seedDev(strapi);
  },
};
