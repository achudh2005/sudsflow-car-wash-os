import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import { notifications, roles, users } from '../../db/schema/index.js';
import { emitBranchEvent } from '../../realtime/socket.js';

export class NotificationsService {
  async listForUser(branchId: string, userId: string) {
    const db = getDb();
    return db
      .select()
      .from(notifications)
      .where(and(eq(notifications.branchId, branchId), eq(notifications.userId, userId)))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
  }

  async notifyOwners(
    branchId: string,
    params: { type: string; title: string; body: string; metadata?: unknown },
  ) {
    const db = getDb();
    const ownerRows = await db
      .select({ id: users.id })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(and(eq(users.branchId, branchId), eq(roles.slug, 'owner')));

    for (const owner of ownerRows) {
      const [created] = await db
        .insert(notifications)
        .values({
          branchId,
          userId: owner.id,
          type: params.type,
          title: params.title,
          body: params.body,
          metadata: params.metadata ?? null,
        })
        .returning();
      emitBranchEvent(branchId, 'notification:new', created, 'owner');
    }
  }

  async markRead(userId: string, notificationId: string) {
    const db = getDb();
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)));
  }

  async markAllRead(userId: string) {
    const db = getDb();
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.userId, userId));
  }
}

export const notificationsService = new NotificationsService();
