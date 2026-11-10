import { factories } from '@strapi/strapi';

// Write-only for users: POST /api/feedbacks. No list/read/update/delete —
// feedback is read in the admin panel only.
export default factories.createCoreRouter('api::feedback.feedback', {
  only: ['create'],
});
