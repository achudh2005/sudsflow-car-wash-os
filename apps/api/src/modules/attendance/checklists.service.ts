import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import {
  cashDrawerSessions,
  shiftChecklistSubmissions,
  shiftChecklistTemplates,
} from '../../db/schema/index.js';
import { auditService } from '../audit/audit.service.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { AppError } from '../../utils/errors.js';

export interface ChecklistTemplateItem {
  id: string;
  label: string;
  photoRequired: boolean;
}

export interface ChecklistResultItem {
  itemId: string;
  label: string;
  status: 'ok' | 'problem';
  photoUrl?: string | null;
  note?: string | null;
}

export const checklistsService = {
  async listTemplates(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(shiftChecklistTemplates)
      .where(
        and(
          eq(shiftChecklistTemplates.branchId, branchId),
          eq(shiftChecklistTemplates.isActive, true),
        ),
      )
      .orderBy(desc(shiftChecklistTemplates.createdAt));
  },

  async createTemplate(input: {
    branchId: string;
    actorUserId: string;
    shiftType: 'opening' | 'closing';
    title: string;
    dueTime: string;
    items: ChecklistTemplateItem[];
  }) {
    const db = getDb();
    const [created] = await db
      .insert(shiftChecklistTemplates)
      .values({
        branchId: input.branchId,
        shiftType: input.shiftType,
        title: input.title,
        dueTime: input.dueTime,
        items: input.items,
        isActive: true,
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'checklist.template_created',
      entityType: 'shift_checklist_template',
      entityId: created!.id,
      afterState: created,
    });

    return created!;
  },

  async submitChecklist(input: {
    branchId: string;
    actorUserId: string;
    templateId: string;
    submissionDate?: string;
    results: ChecklistResultItem[];
  }) {
    const db = getDb();
    const [tpl] = await db
      .select()
      .from(shiftChecklistTemplates)
      .where(
        and(
          eq(shiftChecklistTemplates.id, input.templateId),
          eq(shiftChecklistTemplates.branchId, input.branchId),
        ),
      )
      .limit(1);
    if (!tpl) throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Checklist template not found.');

    // Enforce photo proof for any photoRequired item OR any item marked 'problem'
    for (const resItem of input.results) {
      const tplItem = tpl.items.find((i) => i.id === resItem.itemId);
      const needsPhoto = Boolean(tplItem?.photoRequired) || resItem.status === 'problem';
      if (needsPhoto && (!resItem.photoUrl || !resItem.photoUrl.trim())) {
        throw new AppError(
          400,
          'PHOTO_PROOF_REQUIRED',
          `Photo proof is required for "${resItem.label}".`,
        );
      }
    }

    let cashExpectedPaise: number | null = null;
    let cashCountedPaise: number | null = null;
    if (tpl.shiftType === 'closing') {
      const [drawer] = await db
        .select()
        .from(cashDrawerSessions)
        .where(eq(cashDrawerSessions.branchId, input.branchId))
        .orderBy(desc(cashDrawerSessions.openedAt))
        .limit(1);
      if (drawer) {
        cashExpectedPaise = drawer.expectedCashPaise ?? drawer.openingFloatPaise;
        cashCountedPaise = drawer.countedCashPaise ?? null;
      }
    }

    const submissionDate = input.submissionDate ?? new Date().toISOString().slice(0, 10);
    const [created] = await db
      .insert(shiftChecklistSubmissions)
      .values({
        branchId: input.branchId,
        templateId: tpl.id,
        shiftType: tpl.shiftType,
        submissionDate,
        submittedByUserId: input.actorUserId,
        results: input.results,
        cashExpectedPaise,
        cashCountedPaise,
        ownerStatus: 'pending_review',
      })
      .returning();

    const problems = input.results.filter((r) => r.status === 'problem');
    if (problems.length > 0) {
      await notificationsService.notifyOwners(input.branchId, {
        type: 'checklist_problem',
        title: `${tpl.shiftType.toUpperCase()} Checklist Flagged (${problems.length} issue)`,
        body: problems.map((p) => p.label).join(', '),
        metadata: { submissionId: created!.id },
      });
    }

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'checklist.submitted',
      entityType: 'shift_checklist_submission',
      entityId: created!.id,
      afterState: { shiftType: tpl.shiftType, problemCount: problems.length },
    });

    return created!;
  },

  async getTodayStatus(branchId: string, dateStr = new Date().toISOString().slice(0, 10)) {
    const db = getDb();
    const templates = await this.listTemplates(branchId);
    const submissions = await db
      .select()
      .from(shiftChecklistSubmissions)
      .where(
        and(
          eq(shiftChecklistSubmissions.branchId, branchId),
          eq(shiftChecklistSubmissions.submissionDate, dateStr),
        ),
      )
      .orderBy(desc(shiftChecklistSubmissions.createdAt));

    const openingDone = submissions.some((s) => s.shiftType === 'opening');
    const closingDone = submissions.some((s) => s.shiftType === 'closing');

    return {
      date: dateStr,
      templates,
      submissions,
      openingDone,
      closingDone,
    };
  },

  async reviewSubmission(input: {
    branchId: string;
    submissionId: string;
    actorUserId: string;
    status: 'approved' | 'flagged';
    comment: string;
  }) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(shiftChecklistSubmissions)
      .where(
        and(
          eq(shiftChecklistSubmissions.id, input.submissionId),
          eq(shiftChecklistSubmissions.branchId, input.branchId),
        ),
      )
      .limit(1);
    if (!existing) throw new AppError(404, 'SUBMISSION_NOT_FOUND', 'Submission not found.');

    const [updated] = await db
      .update(shiftChecklistSubmissions)
      .set({
        ownerStatus: input.status,
        ownerComment: input.comment,
        reviewedByUserId: input.actorUserId,
        reviewedAt: new Date(),
      })
      .where(eq(shiftChecklistSubmissions.id, existing.id))
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: `checklist.${input.status}`,
      entityType: 'shift_checklist_submission',
      entityId: existing.id,
      afterState: { ownerStatus: input.status, ownerComment: input.comment },
    });

    return updated!;
  },
};
