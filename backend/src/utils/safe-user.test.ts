import { describe, expect, it } from 'vitest';
import { attachSafeUser, pickSafeUser } from './safe-user';

describe('pickSafeUser', () => {
  it('keeps only id and the browse-safe fields', () => {
    expect(
      pickSafeUser({ id: 7, first_name: 'Nadine', mobile: '0171', email: 'x@y.de' })
    ).toEqual({ id: 7, first_name: 'Nadine' });
  });
});

describe('attachSafeUser', () => {
  it('sets the relation per row and null when the user is gone', async () => {
    const strapi = {
      db: {
        query: () => ({
          findMany: async () => [
            { id: 1, driver: { id: 10, first_name: 'Viola', mobile: '0171' } },
            { id: 2, driver: null },
          ],
        }),
      },
    };
    const rows: any[] = [{ id: 1 }, { id: 2 }];
    await attachSafeUser(strapi, 'api::ride.ride', 'driver', rows);
    expect(rows[0].driver).toEqual({ id: 10, first_name: 'Viola' });
    expect(rows[1].driver).toBeNull();
  });
});
