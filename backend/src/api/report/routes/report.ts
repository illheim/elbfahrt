import { factories } from '@strapi/strapi';

// Write-only: POST /api/reports. Reports are read and handled in the admin.
export default factories.createCoreRouter('api::report.report', { only: ['create'] });
