import { and, desc, eq, inArray } from 'drizzle-orm';
import { formatINRFromPaise, normalizePhoneE164 } from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  bookings,
  businessSettings,
  conciergeEvents,
  conciergeSessions,
  customerConsents,
  customers,
  serviceOrders,
  servicePackages,
  vehicles,
} from '../../db/schema/index.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { AppError } from '../../utils/errors.js';

export type ConciergeLang = 'en' | 'ml';

const MENU_EN = [
  'Welcome to SudsFlow! Reply with a number or option:',
  '1) Price list',
  '2) Book a wash',
  '3) Check my car',
  '4) Timings & location',
  '5) Talk to a person',
].join('\n');

const MENU_ML = [
  'സഡ്സ്ഫ്ലോയിലേക്ക് സ്വാഗതം! ഒരു നമ്പർ തിരഞ്ഞെടുക്കുക:',
  '1) വിലവിവരപ്പട്ടിക (Price list)',
  '2) വാഷ് ബുക്ക് ചെയ്യുക (Book a wash)',
  '3) എന്റെ കാറിന്റെ സ്റ്റാറ്റസ് (Check my car)',
  '4) സമയവും ലൊക്കേഷനും (Timings & location)',
  '5) സ്റ്റാഫുമായി സംസാരിക്കുക (Talk to a person)',
].join('\n');

export const conciergeService = {
  async handleInboundMessage(input: {
    branchId: string;
    phone: string;
    text: string;
    language?: ConciergeLang;
    now?: Date;
  }) {
    const startMs = Date.now();
    const db = getDb();
    const now = input.now ?? new Date();
    const phone = normalizePhoneE164(input.phone);
    const trimmed = input.text.trim();
    const lower = trimmed.toLowerCase();

    const [cust] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.branchId, input.branchId), eq(customers.phone, phone)))
      .limit(1);

    let [session] = await db
      .select()
      .from(conciergeSessions)
      .where(and(eq(conciergeSessions.branchId, input.branchId), eq(conciergeSessions.phone, phone)))
      .limit(1);

    const lang: ConciergeLang =
      input.language ??
      (session?.language as ConciergeLang | undefined) ??
      ((cust?.preferredLanguage as ConciergeLang | undefined) || 'en');

    if (!session) {
      const [created] = await db
        .insert(conciergeSessions)
        .values({
          branchId: input.branchId,
          phone,
          customerId: cust?.id ?? null,
          language: lang,
          state: 'menu',
          lastInboundAt: now,
        })
        .returning();
      session = created!;
    } else {
      await db
        .update(conciergeSessions)
        .set({
          language: lang,
          customerId: cust?.id ?? session.customerId,
          lastInboundAt: now,
          updatedAt: now,
        })
        .where(eq(conciergeSessions.id, session.id));
    }

    // Spam / abuse protection
    if (session.blockedUntil && session.blockedUntil > now) {
      return {
        sessionId: session.id,
        paused: false,
        blocked: true,
        reply: '',
        intent: 'blocked',
      };
    }

    // STOP / START opt-out handling
    if (lower === 'stop' || lower === 'unsubscribe') {
      if (cust) {
        await db
          .update(customerConsents)
          .set({ marketingWhatsapp: false, marketingOptOutAt: now, updatedAt: now })
          .where(eq(customerConsents.customerId, cust.id));
      }
      await db.insert(conciergeEvents).values({
        branchId: input.branchId,
        sessionId: session.id,
        intent: 'stop',
        responseMs: Date.now() - startMs,
      });
      return {
        sessionId: session.id,
        paused: false,
        blocked: false,
        intent: 'stop',
        reply:
          lang === 'ml'
            ? 'നിങ്ങളെ മാർക്കറ്റിംഗ് സന്ദേശങ്ങളിൽ നിന്ന് ഒഴിവാക്കിയിരിക്കുന്നു. വീണ്ടും ആരംഭിക്കാൻ START എന്ന് അയയ്ക്കുക.'
            : 'You have been opted out of marketing messages. Reply START anytime to resume.',
      };
    }

    // Human handoff pause window (30 minutes after a human reply)
    if (session.botPausedUntil && session.botPausedUntil > now) {
      return {
        sessionId: session.id,
        paused: true,
        blocked: false,
        intent: 'handoff_active',
        reply: '',
      };
    }

    const logIntent = async (intent: string) => {
      await db.insert(conciergeEvents).values({
        branchId: input.branchId,
        sessionId: session!.id,
        intent,
        responseMs: Math.max(1, Date.now() - startMs),
      });
    };

    // Multi-step booking flow
    if (session.state === 'booking_package') {
      const pkgs = await db
        .select()
        .from(servicePackages)
        .where(and(eq(servicePackages.branchId, input.branchId), eq(servicePackages.isActive, true)));

      const idx = Number.parseInt(trimmed, 10) - 1;
      const chosen =
        (!Number.isNaN(idx) && pkgs[idx]) ||
        pkgs.find((p) => p.name.toLowerCase().includes(lower));

      if (chosen) {
        await db
          .update(conciergeSessions)
          .set({
            state: 'booking_slot',
            draftBooking: { packageId: chosen.id, packageName: chosen.name },
            unknownStreak: 0,
            updatedAt: now,
          })
          .where(eq(conciergeSessions.id, session.id));
        await logIntent('book_wash');
        return {
          sessionId: session.id,
          paused: false,
          blocked: false,
          intent: 'book_wash',
          reply:
            lang === 'ml'
              ? `${chosen.name} തിരഞ്ഞെടുത്തു. നാളെ 10:00 AM അല്ലെങ്കിൽ 02:00 PM സ്ലോട്ട് തിരഞ്ഞെടുക്കുക (ഉദാ: "10:00").`
              : `Selected ${chosen.name}. Reply with preferred slot tomorrow (e.g. "10:00" or "14:00").`,
        };
      }
    }

    if (session.state === 'booking_slot') {
      const slotMatch = trimmed.match(/(\d{1,2})(?::(\d{2}))?/);
      if (slotMatch && cust) {
        const hour = Math.min(18, Math.max(8, Number.parseInt(slotMatch[1]!, 10)));
        const scheduledAt = new Date(now.getTime() + 24 * 3600 * 1000);
        scheduledAt.setHours(hour, 0, 0, 0);

        const draft = session.draftBooking as { packageId?: string; packageName?: string };
        const [booking] = await db
          .insert(bookings)
          .values({
            branchId: input.branchId,
            customerId: cust.id,
            packageId: draft.packageId ?? null,
            scheduledAt,
            status: 'confirmed',
            notes: 'Booked via WhatsApp Concierge Bot',
          })
          .returning();

        await db
          .update(conciergeSessions)
          .set({ state: 'menu', draftBooking: {}, unknownStreak: 0, updatedAt: now })
          .where(eq(conciergeSessions.id, session.id));
        await logIntent('book_wash');

        return {
          sessionId: session.id,
          paused: false,
          blocked: false,
          intent: 'book_wash',
          bookingId: booking!.id,
          reply:
            lang === 'ml'
              ? `ബുക്കിംഗ് സ്ഥിരീകരിച്ചു! (${draft.packageName ?? 'Wash'} · നാളെ ${hour}:00).`
              : `Booking confirmed! ${draft.packageName ?? 'Wash'} scheduled for tomorrow at ${hour}:00.`,
        };
      }
    }

    // Main menu intents
    if (lower === '1' || lower.includes('price') || lower.includes('വില')) {
      const pkgs = await db
        .select()
        .from(servicePackages)
        .where(and(eq(servicePackages.branchId, input.branchId), eq(servicePackages.isActive, true)));
      const lines = pkgs.map((p, i) => `${i + 1}. ${p.name} — ${formatINRFromPaise(p.basePricePaise)}`);
      await db
        .update(conciergeSessions)
        .set({ state: 'menu', unknownStreak: 0, updatedAt: now })
        .where(eq(conciergeSessions.id, session.id));
      await logIntent('price_list');
      return {
        sessionId: session.id,
        paused: false,
        blocked: false,
        intent: 'price_list',
        reply: `${lang === 'ml' ? 'ഞങ്ങളുടെ പാക്കേജുകൾ:' : 'Our Live Packages:'}\n${lines.join('\n')}`,
      };
    }

    if (lower === '2' || lower.includes('book') || lower.includes('ബുക്ക്')) {
      const pkgs = await db
        .select()
        .from(servicePackages)
        .where(and(eq(servicePackages.branchId, input.branchId), eq(servicePackages.isActive, true)));
      await db
        .update(conciergeSessions)
        .set({ state: 'booking_package', unknownStreak: 0, updatedAt: now })
        .where(eq(conciergeSessions.id, session.id));
      await logIntent('book_wash');
      const list = pkgs.map((p, i) => `${i + 1}) ${p.name}`).join('\n');
      return {
        sessionId: session.id,
        paused: false,
        blocked: false,
        intent: 'book_wash',
        reply: `${lang === 'ml' ? 'പാക്കേജ് നമ്പർ തിരഞ്ഞെടുക്കുക:' : 'Reply with the package number to book:'}\n${list}`,
      };
    }

    if (lower === '3' || lower.includes('check') || lower.includes('status') || lower.includes('കാർ')) {
      await db
        .update(conciergeSessions)
        .set({ state: 'menu', unknownStreak: 0, updatedAt: now })
        .where(eq(conciergeSessions.id, session.id));
      await logIntent('check_car');

      if (!cust) {
        return {
          sessionId: session.id,
          paused: false,
          blocked: false,
          intent: 'check_car',
          reply:
            lang === 'ml'
              ? 'ഈ നമ്പറിൽ സജീവമായ കാറുകളൊന്നും കണ്ടെത്തിയില്ല.'
              : 'No vehicles or active washes found linked to your phone number.',
        };
      }

      const activeOrders = await db
        .select({
          orderNumber: serviceOrders.orderNumber,
          status: serviceOrders.status,
          estimatedReadyAt: serviceOrders.estimatedReadyAt,
          plateFormatted: vehicles.plateFormatted,
        })
        .from(serviceOrders)
        .innerJoin(vehicles, eq(serviceOrders.vehicleId, vehicles.id))
        .where(
          and(
            eq(serviceOrders.branchId, input.branchId),
            eq(serviceOrders.customerId, cust.id),
            inArray(serviceOrders.status, [
              'received',
              'waiting',
              'washing_started',
              'exterior_cleaning',
              'interior_cleaning',
              'washing_completed',
              'quality_check',
              'ready_for_pickup',
            ]),
          ),
        )
        .orderBy(desc(serviceOrders.createdAt))
        .limit(3);

      const summary =
        activeOrders.length === 0
          ? lang === 'ml'
            ? 'നിങ്ങളുടെ നമ്പറിൽ ഇപ്പോൾ സജീവമായ വാഷ് ഓർഡറുകളൊന്നുമില്ല.'
            : 'No active wash orders found for your number right now.'
          : activeOrders
              .map(
                (o) =>
                  `${o.plateFormatted} (${o.orderNumber}): ${o.status.replace(/_/g, ' ')}`,
              )
              .join('\n');

      return {
        sessionId: session.id,
        paused: false,
        blocked: false,
        intent: 'check_car',
        reply: summary,
      };
    }

    if (lower === '4' || lower.includes('timing') || lower.includes('location') || lower.includes('സമയം')) {
      const [settings] = await db
        .select()
        .from(businessSettings)
        .where(eq(businessSettings.branchId, input.branchId))
        .limit(1);
      await db
        .update(conciergeSessions)
        .set({ state: 'menu', unknownStreak: 0, updatedAt: now })
        .where(eq(conciergeSessions.id, session.id));
      await logIntent('timings_location');
      return {
        sessionId: session.id,
        paused: false,
        blocked: false,
        intent: 'timings_location',
        reply: `${settings?.businessName ?? 'SudsFlow'} · ${settings?.addressLine1 ?? 'Pala, Kerala'} · Open 08:30 AM – 07:30 PM · Call ${settings?.phone ?? ''}`,
      };
    }

    if (lower === '5' || lower.includes('person') || lower.includes('human') || lower.includes('സ്റ്റാഫ്')) {
      await db
        .update(conciergeSessions)
        .set({
          state: 'handoff',
          handoffRequestedAt: now,
          resolvedWithoutHuman: false,
          unknownStreak: 0,
          updatedAt: now,
        })
        .where(eq(conciergeSessions.id, session.id));
      await notificationsService.notifyOwners(input.branchId, {
        type: 'concierge_handoff',
        title: 'WhatsApp Handoff Requested',
        body: `${cust?.fullName ?? phone} asked to talk to a person.`,
        metadata: { sessionId: session.id, phone },
      });
      await logIntent('human_handoff');
      return {
        sessionId: session.id,
        paused: false,
        blocked: false,
        intent: 'human_handoff',
        reply:
          lang === 'ml'
            ? 'ഞങ്ങളുടെ ടീം ഉടൻ നിങ്ങളോട് സംസാരിക്കും. ദയവായി കാത്തിരിക്കുക.'
            : 'Connecting you to our team now. A staff member will reply shortly.',
      };
    }

    // Greeting or unknown input
    const isGreeting = ['hi', 'hello', 'hey', 'menu', 'start', 'namaskaram'].includes(lower);
    if (isGreeting) {
      await db
        .update(conciergeSessions)
        .set({ state: 'menu', unknownStreak: 0, updatedAt: now })
        .where(eq(conciergeSessions.id, session.id));
      await logIntent('menu');
      return {
        sessionId: session.id,
        paused: false,
        blocked: false,
        intent: 'menu',
        reply: lang === 'ml' ? MENU_ML : MENU_EN,
      };
    }

    const nextStreak = (session.unknownStreak ?? 0) + 1;
    if (nextStreak >= 5) {
      await db
        .update(conciergeSessions)
        .set({
          unknownStreak: nextStreak,
          blockedUntil: new Date(now.getTime() + 15 * 60_000),
          updatedAt: now,
        })
        .where(eq(conciergeSessions.id, session.id));
      await logIntent('unknown');
      return {
        sessionId: session.id,
        paused: false,
        blocked: true,
        intent: 'blocked',
        reply: 'Too many unrecognized messages. Please try again in 15 minutes.',
      };
    }

    if (nextStreak >= 2) {
      await db
        .update(conciergeSessions)
        .set({
          state: 'handoff',
          handoffRequestedAt: now,
          resolvedWithoutHuman: false,
          unknownStreak: nextStreak,
          updatedAt: now,
        })
        .where(eq(conciergeSessions.id, session.id));
      await logIntent('human_handoff');
      return {
        sessionId: session.id,
        paused: false,
        blocked: false,
        intent: 'human_handoff',
        reply:
          lang === 'ml'
            ? 'ക്ഷമിക്കണം, എനിക്ക് മനസ്സിലായില്ല. സ്റ്റാഫുമായി ബന്ധിപ്പിക്കുന്നു.'
            : 'Let me connect you with a person from our team to help right away.',
      };
    }

    await db
      .update(conciergeSessions)
      .set({ unknownStreak: nextStreak, updatedAt: now })
      .where(eq(conciergeSessions.id, session.id));
    await logIntent('unknown');
    return {
      sessionId: session.id,
      paused: false,
      blocked: false,
      intent: 'menu',
      reply: lang === 'ml' ? MENU_ML : MENU_EN,
    };
  },

  async recordHumanReply(input: {
    branchId: string;
    sessionId: string;
    message: string;
    now?: Date;
  }) {
    const db = getDb();
    const now = input.now ?? new Date();
    const [session] = await db
      .select()
      .from(conciergeSessions)
      .where(
        and(
          eq(conciergeSessions.id, input.sessionId),
          eq(conciergeSessions.branchId, input.branchId),
        ),
      )
      .limit(1);
    if (!session) throw new AppError(404, 'SESSION_NOT_FOUND', 'Concierge session not found.');

    const pausedUntil = new Date(now.getTime() + 30 * 60_000);
    const [updated] = await db
      .update(conciergeSessions)
      .set({
        state: 'handoff',
        botPausedUntil: pausedUntil,
        resolvedWithoutHuman: false,
        updatedAt: now,
      })
      .where(eq(conciergeSessions.id, session.id))
      .returning();

    return { session: updated!, replySent: input.message, botPausedUntil: pausedUntil };
  },

  async getAnalytics(branchId: string) {
    const db = getDb();
    const sessions = await db
      .select()
      .from(conciergeSessions)
      .where(eq(conciergeSessions.branchId, branchId))
      .orderBy(desc(conciergeSessions.updatedAt));

    const events = await db
      .select()
      .from(conciergeEvents)
      .where(eq(conciergeEvents.branchId, branchId));

    const totalConversations = sessions.length;
    const resolvedWithoutHuman = sessions.filter((s) => s.resolvedWithoutHuman).length;
    const resolvedWithoutStaffPct =
      totalConversations > 0
        ? Math.round((resolvedWithoutHuman / totalConversations) * 100)
        : 100;

    const intentCounts = new Map<string, number>();
    let totalMs = 0;
    for (const ev of events) {
      intentCounts.set(ev.intent, (intentCounts.get(ev.intent) ?? 0) + 1);
      totalMs += ev.responseMs;
    }

    const handoffQueue = sessions
      .filter((s) => s.state === 'handoff')
      .map((s) => ({
        sessionId: s.id,
        phone: s.phone,
        language: s.language,
        handoffRequestedAt: s.handoffRequestedAt,
        botPausedUntil: s.botPausedUntil,
      }));

    return {
      totalConversations,
      resolvedWithoutStaffPct,
      botBookingsCount: intentCounts.get('book_wash') ?? 0,
      avgResponseMs: events.length > 0 ? Math.round(totalMs / events.length) : 0,
      topIntents: Array.from(intentCounts.entries())
        .map(([intent, count]) => ({ intent, count }))
        .sort((a, b) => b.count - a.count),
      handoffQueue,
    };
  },
};
