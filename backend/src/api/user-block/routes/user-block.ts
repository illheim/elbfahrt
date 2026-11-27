import { factories } from '@strapi/strapi';

// No content-API routes: blocks are managed through /me/blocks only.
export default factories.createCoreRouter('api::user-block.user-block', { only: [] });
