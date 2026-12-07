import { and, desc, eq, ilike, or } from 'drizzle-orm';
import { normalizePhoneE164 } from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  customerConsents,
  customers,
  serviceOrders,
  vehicles,
} from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';

export class CustomersService {
  async list(branchId: string, search?: string) {
    const db = getDb();
    const conditions = [eq(customers.branchId, branchId)];
    if (search && search.trim()) {
      const pattern = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(customers.fullName, pattern),
          ilike(customers.phone, pattern),
          ilike(customers.customerCode, pattern),
        )!,
      );
    }
    return db
      .select()
      .from(customers)
      .where(and(...conditions))
      .orderBy(desc(customers.lastVisitAt), desc(customers.createdAt))
      .limit(100);
  }

  async findByPhone(branchId: string, rawPhone: string) {
    const db = getDb();
    const phone = normalizePhoneE164(rawPhone);
    const [row] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.branchId, branchId), eq(customers.phone, phone)))
      .limit(1);
    return row ?? null;
  }

  async getById(branchId: string, customerId: string) {
    const db = getDb();
    const [cust] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.branchId, branchId), eq(customers.id, customerId)))
      .limit(1);
    if (!cust) throw Errors.notFound('Customer');

    const custVehicles = await db
      .select()
      .from(vehicles)
      .where(and(eq(vehicles.branchId, branchId), eq(vehicles.customerId, customerId)));

    const orders = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.branchId, branchId), eq(serviceOrders.customerId, customerId)))
      .orderBy(desc(serviceOrders.createdAt))
      .limit(50);

    return { ...cust, vehicles: custVehicles, orders };
  }

  async create(
    branchId: string,
    actorUserId: string,
    input: {
      fullName: string;
      phone: string;
      whatsappNumber?: string;
      email?: string;
      address?: string;
      preferredLanguage?: 'en' | 'ml';
      notes?: string;
      marketingConsent?: boolean;
    },
  ) {
    const db = getDb();
    const phone = normalizePhoneE164(input.phone);
    const existing = await this.findByPhone(branchId, phone);
    if (existing) {
      throw Errors.conflict(
        `Customer ${existing.fullName} already exists with phone ${phone}`,
      );
    }

    const existingRows = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.branchId, branchId));
    const code = `CUST-${String(existingRows.length + 1).padStart(4, '0')}`;

    const [created] = await db
      .insert(customers)
      .values({
        branchId,
        customerCode: code,
        fullName: input.fullName,
        phone,
        whatsappNumber: input.whatsappNumber ? normalizePhoneE164(input.whatsappNumber) : phone,
        email: input.email || null,
        address: input.address || null,
        preferredLanguage: input.preferredLanguage ?? 'en',
        notes: input.notes || null,
      })
      .returning();

    await db.insert(customerConsents).values({
      branchId,
      customerId: created!.id,
      transactionalWhatsapp: true,
      marketingWhatsapp: input.marketingConsent ?? true,
      marketingOptInAt: input.marketingConsent === false ? null : new Date(),
      consentSource: 'registration',
    });

    await auditService.record({
      branchId,
      actorUserId,
      action: 'CUSTOMER_CREATED',
      entityType: 'customer',
      entityId: created!.id,
      afterState: { fullName: created!.fullName, phone: created!.phone },
    });

    return created!;
  }

  async update(
    branchId: string,
    actorUserId: string,
    customerId: string,
    input: Partial<{
      fullName: string;
      phone: string;
      whatsappNumber: string;
      email: string;
      address: string;
      preferredLanguage: 'en' | 'ml';
      notes: string;
    }>,
  ) {
    const db = getDb();
    const existing = await this.getById(branchId, customerId);
    const [updated] = await db
      .update(customers)
      .set({
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.phone !== undefined ? { phone: normalizePhoneE164(input.phone) } : {}),
        ...(input.whatsappNumber !== undefined
          ? { whatsappNumber: normalizePhoneE164(input.whatsappNumber) }
          : {}),
        ...(input.email !== undefined ? { email: input.email || null } : {}),
        ...(input.address !== undefined ? { address: input.address || null } : {}),
        ...(input.preferredLanguage !== undefined
          ? { preferredLanguage: input.preferredLanguage }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(customers.id, customerId), eq(customers.branchId, branchId)))
      .returning();

    await auditService.record({
      branchId,
      actorUserId,
      action: 'CUSTOMER_UPDATED',
      entityType: 'customer',
      entityId: customerId,
      beforeState: { fullName: existing.fullName, phone: existing.phone },
      afterState: { fullName: updated!.fullName, phone: updated!.phone },
    });

    return updated!;
  }

  async exportDpdpData(branchId: string, actorUserId: string, customerId: string) {
    const db = getDb();
    const detail = await this.getById(branchId, customerId);
    const consents = await db
      .select()
      .from(customerConsents)
      .where(eq(customerConsents.customerId, customerId));

    await auditService.record({
      branchId,
      actorUserId,
      action: 'CUSTOMER_DPDP_EXPORTED',
      entityType: 'customer',
      entityId: customerId,
    });

    return {
      exportedAt: new Date().toISOString(),
      standard: 'India DPDP Act 2023',
      customer: detail,
      consents,
    };
  }

  async anonymizeDpdp(branchId: string, actorUserId: string, customerId: string) {
    const db = getDb();
    const existing = await this.getById(branchId, customerId);
    const anonymizedPhone = `+91000${customerId.replace(/-/g, '').slice(0, 7)}`;

    const [updated] = await db
      .update(customers)
      .set({
        fullName: `Anonymized (${existing.customerCode})`,
        phone: anonymizedPhone,
        whatsappNumber: anonymizedPhone,
        email: null,
        address: null,
        birthday: null,
        notes: 'Anonymized under DPDP request',
        updatedAt: new Date(),
      })
      .where(and(eq(customers.id, customerId), eq(customers.branchId, branchId)))
      .returning();

    await db
      .update(customerConsents)
      .set({
        transactionalWhatsapp: false,
        marketingWhatsapp: false,
        marketingOptOutAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(customerConsents.customerId, customerId));

    await auditService.record({
      branchId,
      actorUserId,
      action: 'CUSTOMER_DPDP_ANONYMIZED',
      entityType: 'customer',
      entityId: customerId,
      beforeState: { customerCode: existing.customerCode },
      afterState: { anonymized: true },
    });

    return updated!;
  }
}

export const customersService = new CustomersService();
