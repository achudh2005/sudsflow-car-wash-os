import { eq } from 'drizzle-orm';
import {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlags,
  type UpdateBusinessSettingsInput,
} from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import { businessSettings } from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';

export class SettingsService {
  async getByBranch(branchId: string) {
    const db = getDb();
    const [settings] = await db
      .select()
      .from(businessSettings)
      .where(eq(businessSettings.branchId, branchId))
      .limit(1);

    if (!settings) {
      throw Errors.notFound('Business settings');
    }
    return settings;
  }

  async update(branchId: string, actorUserId: string, input: UpdateBusinessSettingsInput) {
    const db = getDb();
    const existing = await this.getByBranch(branchId);

    const [updated] = await db
      .update(businessSettings)
      .set({
        ...input,
        email: input.email === '' ? null : input.email,
        gstin: input.gstin === '' ? null : input.gstin,
        googleReviewUrl: input.googleReviewUrl === '' ? null : input.googleReviewUrl,
        updatedAt: new Date(),
      })
      .where(eq(businessSettings.branchId, branchId))
      .returning();

    await auditService.record({
      branchId,
      actorUserId,
      action: 'SETTINGS_UPDATED',
      entityType: 'business_settings',
      entityId: existing.id,
      beforeState: { businessName: existing.businessName, gstin: existing.gstin },
      afterState: { businessName: updated!.businessName, gstin: updated!.gstin },
    });

    return updated!;
  }

  async getFeatureFlags(branchId: string): Promise<FeatureFlags> {
    const settings = await this.getByBranch(branchId);
    return { ...DEFAULT_FEATURE_FLAGS, ...(settings.featureFlags ?? {}) };
  }

  async updateFeatureFlags(
    branchId: string,
    actorUserId: string,
    patch: Partial<FeatureFlags>,
  ): Promise<FeatureFlags> {
    const db = getDb();
    const existing = await this.getByBranch(branchId);
    const before = { ...DEFAULT_FEATURE_FLAGS, ...(existing.featureFlags ?? {}) };
    const next: FeatureFlags = { ...before, ...patch };

    await db
      .update(businessSettings)
      .set({ featureFlags: next, updatedAt: new Date() })
      .where(eq(businessSettings.branchId, branchId));

    await auditService.record({
      branchId,
      actorUserId,
      action: 'FEATURE_FLAGS_UPDATED',
      entityType: 'business_settings',
      entityId: existing.id,
      beforeState: before,
      afterState: next,
    });

    return next;
  }
}

export const settingsService = new SettingsService();
