import { z } from 'zod';
import { formatINRFromPaise } from '@sudsflow/shared';
import { auditService } from '../audit/audit.service.js';
import { financeService } from '../finance/finance.service.js';
import { growthService } from '../growth/growth.service.js';
import { peopleService } from '../people/people.service.js';
import { reportsService } from '../reports/reports.service.js';

export const aiQuerySchema = z.object({
  question: z.string().trim().min(2).max(500),
});

export interface AiAssistantReply {
  answer: string;
  toolUsed: string;
  period: string;
  data: unknown;
}

/**
 * Whitelisted read-only analytics tools. Never generates or executes free-form SQL.
 */
export class AiAssistantService {
  async ask(branchId: string, actorUserId: string, question: string): Promise<AiAssistantReply> {
    const q = question.toLowerCase();
    const today = new Date().toISOString().slice(0, 10);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);

    let reply: AiAssistantReply;

    if (q.includes('profit') || q.includes('revenue') || q.includes('income') || q.includes('expense')) {
      const summary = await financeService.getFinancialSummary(branchId);
      reply = {
        toolUsed: 'getFinancialSummary',
        period: 'All recorded transactions (derived)',
        data: summary,
        answer:
          `Based on recorded invoices, payments, refunds, and expenses: ` +
          `Gross Revenue is ${formatINRFromPaise(summary.grossRevenuePaise)}, ` +
          `Net Revenue is ${formatINRFromPaise(summary.netRevenuePaise)}, ` +
          `Paid Cash Collected is ${formatINRFromPaise(summary.paidCashPaise)}, ` +
          `and Net Operating Profit is ${formatINRFromPaise(summary.netOperatingProfitPaise)}. ` +
          `Unpaid receivables stand at ${formatINRFromPaise(summary.unpaidReceivablesPaise)}.`,
      };
    } else if (q.includes('employee') || q.includes('staff') || q.includes('washed the most')) {
      const perf = await peopleService.getEmployeePerformance(branchId);
      const sorted = [...perf].sort((a, b) => b.tasksCompleted - a.tasksCompleted);
      const top = sorted[0];
      reply = {
        toolUsed: 'getEmployeePerformance',
        period: 'All task-level assignments',
        data: sorted,
        answer: top
          ? `Top performer by completed tasks is ${top.fullName} (${top.tasksCompleted} tasks completed, ${top.reworkCount} rework).`
          : 'No employee task contributions have been recorded yet.',
      };
    } else if (q.includes('package') || q.includes('service') || q.includes('promote')) {
      const analytics = await reportsService.getAnalytics(branchId, thirtyDaysAgo, today);
      const topPkg = analytics.popularPackages[0];
      reply = {
        toolUsed: 'getPopularPackagesAnalytics',
        period: `${thirtyDaysAgo} to ${today}`,
        data: analytics.popularPackages,
        answer: topPkg
          ? `Most popular package over the last 30 days is "${topPkg.name}" with ${topPkg.count} orders (${formatINRFromPaise(topPkg.revenuePaise)} total order value).`
          : 'No package orders recorded in the last 30 days.',
      };
    } else if (q.includes('60 days') || q.includes('inactive') || q.includes('lost') || q.includes('overdue')) {
      const seg = await growthService.getSegments(branchId);
      reply = {
        toolUsed: 'getCustomerSegments',
        period: `As of ${today}`,
        data: seg,
        answer:
          `You have ${seg.segments.lost_60d} customers inactive for 60+ days and ${seg.segments.overdue_21d} customers overdue (21–60 days). ` +
          `Suggested action: ${seg.suggestedAction}`,
      };
    } else {
      const daily = await reportsService.getDailyBusinessReport(branchId, today);
      reply = {
        toolUsed: 'getDailyBusinessReport',
        period: today,
        data: daily,
        answer:
          `Today (${today}): ${daily.vehicles.received} vehicles received, ${daily.vehicles.completed} completed, ` +
          `${daily.vehicles.pending} pending. Staff present: ${daily.attendance.present}/${daily.attendance.totalActive}. ` +
          `Paid cash collected today: ${formatINRFromPaise(daily.accounting.paidCashPaise)}.`,
      };
    }

    await auditService.record({
      branchId,
      actorUserId,
      action: 'AI_ASSISTANT_QUERY',
      entityType: 'ai_assistant',
      afterState: { question, toolUsed: reply.toolUsed, period: reply.period },
    });

    return reply;
  }
}

export const aiAssistantService = new AiAssistantService();
