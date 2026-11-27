/**
 * Reporting and blocking (App Store guideline 1.2). Reports go to the team;
 * a block hides both people from each other everywhere (lists, matches,
 * bookings) until the blocker lifts it under "Mein Profil".
 */

import { api } from './client';

export type ReportReason = 'inappropriate' | 'harassment' | 'spam_fraud' | 'safety' | 'other';

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'inappropriate', label: 'Unangemessener Inhalt' },
  { value: 'harassment', label: 'Belästigung oder Beleidigung' },
  { value: 'spam_fraud', label: 'Spam oder Betrug' },
  { value: 'safety', label: 'Sicherheitsbedenken' },
  { value: 'other', label: 'Sonstiges' },
];

export type ReportTarget =
  | { type: 'ride'; documentId: string }
  | { type: 'ride_request'; documentId: string }
  | { type: 'user'; userId: number };

export async function sendReport(target: ReportTarget, reason: ReportReason, comment: string): Promise<void> {
  await api('/api/reports', {
    method: 'POST',
    body: {
      data: {
        target_type: target.type,
        ...(target.type === 'user'
          ? { target_user_id: target.userId }
          : { target_document_id: target.documentId }),
        reason,
        comment: comment.trim() || undefined,
      },
    },
  });
}

export interface BlockedUser {
  user_id: number;
  first_name: string | null;
  since: string;
}

export async function listBlocks(): Promise<BlockedUser[]> {
  const res = await api<{ data: BlockedUser[] }>('/api/me/blocks');
  return res.data ?? [];
}

export async function blockUser(userId: number): Promise<void> {
  await api('/api/me/blocks', { method: 'POST', body: { user_id: userId } });
}

export async function unblockUser(userId: number): Promise<void> {
  await api(`/api/me/blocks/${userId}`, { method: 'DELETE' });
}
