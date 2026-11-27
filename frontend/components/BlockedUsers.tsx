'use client';

/** "Blockierte Personen" on the profile page — list and lift blocks. */

import { useEffect, useState } from 'react';
import { listBlocks, unblockUser, type BlockedUser } from '@/lib/api/safety';

export function BlockedUsers() {
  const [items, setItems] = useState<BlockedUser[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let live = true;
    listBlocks()
      .then((b) => live && setItems(b))
      .catch(() => live && setError(true));
    return () => {
      live = false;
    };
  }, []);

  async function lift(userId: number) {
    try {
      await unblockUser(userId);
      setItems((cur) => (cur ?? []).filter((b) => b.user_id !== userId));
    } catch {
      setError(true);
    }
  }

  // Nothing to show for most people — don't add an empty box to the profile.
  if (!error && (items === null || items.length === 0)) return null;

  return (
    <section className="flex flex-col gap-2 rounded-md border border-neutral-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-neutral-900">Blockierte Personen</h2>
      {error ? (
        <p className="text-sm text-neutral-500">Liste konnte nicht geladen werden.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {items!.map((b) => (
            <li key={b.user_id} className="flex items-center justify-between text-sm text-neutral-700">
              <span>{b.first_name || 'Person ohne Namen'}</span>
              <button type="button" onClick={() => lift(b.user_id)} className="text-xs text-accent-700 underline">
                Blockierung aufheben
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
