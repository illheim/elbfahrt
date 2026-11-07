import { retirePastTrips } from '../src/utils/cleanup';

/**
 * Scheduled jobs (enabled in config/server.ts; CRON_ENABLED=false turns them off).
 */
export default {
  retirePastTrips: {
    task: async ({ strapi }: { strapi: any }) => {
      await retirePastTrips(strapi);
    },
    // 03:17 every night, Berlin time
    options: { rule: '17 3 * * *', tz: 'Europe/Berlin' },
  },
};
