import type { NotificationRecord, NotificationType } from '../../shared/types.ts';
import { createId, mutateDb, type DatabaseSchema } from '../db.ts';

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedItemId: string;
  relatedMatchId?: string;
}

export function createNotificationInDb(
  db: DatabaseSchema,
  input: CreateNotificationInput
): NotificationRecord | null {
  if (!input.userId || input.userId.startsWith('catalog_sample_')) {
    return null;
  }

  // Prevent duplicate notifications for the same match or expiry event
  const duplicate = db.notifications.find(
    (n) =>
      n.userId === input.userId &&
      n.type === input.type &&
      n.relatedItemId === input.relatedItemId &&
      (input.relatedMatchId ? n.relatedMatchId === input.relatedMatchId : true) &&
      n.message === input.message
  );
  if (duplicate) {
    return duplicate;
  }

  const record: NotificationRecord = {
    id: createId('notif'),
    userId: input.userId,
    type: input.type,
    title: input.title,
    message: input.message,
    relatedItemId: input.relatedItemId,
    relatedMatchId: input.relatedMatchId,
    read: false,
    createdAt: new Date().toISOString(),
  };

  db.notifications.unshift(record);
  return record;
}

export async function runExpirySweep(): Promise<{
  expiredCount: number;
  warnedCount: number;
}> {
  return mutateDb((db) => {
    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    let expiredCount = 0;
    let warnedCount = 0;

    for (const item of db.items) {
      if (item.status === 'recovered' || item.status === 'closed' || item.status === 'expired') {
        continue;
      }
      const expMs = new Date(item.expiresAt).getTime();
      if (Number.isNaN(expMs)) continue;

      if (expMs <= nowMs) {
        item.status = 'expired';
        item.updatedAt = new Date().toISOString();
        expiredCount++;
        createNotificationInDb(db, {
          userId: item.userId,
          type: 'status_change',
          title: 'Report Expired',
          message: `Your ${item.type} report "${item.itemName}" has expired. You can renew it from your dashboard.`,
          relatedItemId: item.id,
        });
      } else if (expMs - nowMs <= sevenDaysMs) {
        const created = createNotificationInDb(db, {
          userId: item.userId,
          type: 'expiry_warning',
          title: 'Report Expiring Soon',
          message: `Your ${item.type} report "${item.itemName}" will expire within 7 days. Renew it in your dashboard to keep matching active.`,
          relatedItemId: item.id,
        });
        if (created) warnedCount++;
      }
    }

    return { expiredCount, warnedCount };
  });
}
