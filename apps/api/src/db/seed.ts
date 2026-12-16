import path from 'node:path';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_SLUGS,
  formatIndianPlate,
  type RoleSlug,
} from '@sudsflow/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { closeDb, getDb, type SudsDb } from './index.js';
import { runMigrations } from './migrate.js';
import {
  attendance,
  branches,
  businessSettings,
  customerConsents,
  customers,
  employees,
  expenseCategories,
  expenses,
  packagePricesByCategory,
  payments,
  permissions,
  qualityChecklistItems,
  rolePermissions,
  roles,
  serviceOrders,
  servicePackages,
  userSessions,
  users,
  vehicles,
} from './schema/index.js';

export async function seedDatabase(db: SudsDb = getDb()): Promise<{
  branchId: string;
  ownerUserId: string;
  staffUserId: string;
}> {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to run demo seed in production environment');
  }

  // 1. Branch
  const existingBranches = await db.select().from(branches).limit(1);
  let branch = existingBranches[0];
  if (!branch) {
    const [inserted] = await db
      .insert(branches)
      .values({
        name: env.DEFAULT_BRANCH_NAME,
        code: 'PALA-01',
        phone: '+919847000001',
        address: 'Main Road, Near Pala Town Bridge, Pala, Kottayam, Kerala 686575',
        city: 'Pala',
        state: 'Kerala',
        timezone: 'Asia/Kolkata',
      })
      .returning();
    branch = inserted!;
  }

  // 2. Business Settings
  const existingSettings = await db
    .select()
    .from(businessSettings)
    .where(eq(businessSettings.branchId, branch.id))
    .limit(1);
  if (existingSettings.length === 0) {
    await db.insert(businessSettings).values({
      branchId: branch.id,
      businessName: 'ABC Car Wash & Detailing Studio',
      tagline: 'Precision foam, spotless finish — right in the heart of Pala.',
      phone: '+919847000001',
      whatsappNumber: '+919847000001',
      email: 'hello@abccarwash.in',
      addressLine1: 'Main Road, Near Pala Town Bridge',
      city: 'Pala',
      district: 'Kottayam',
      state: 'Kerala',
      pincode: '686575',
      gstin: '32AABCA1234F1Z5',
      upiId: 'abccarwash@okicici',
      googleReviewUrl: 'https://g.page/r/example-abc-car-wash/review',
      openingHours: [
        { day: 'mon', isOpen: true, openTime: '08:00', closeTime: '20:00' },
        { day: 'tue', isOpen: true, openTime: '08:00', closeTime: '20:00' },
        { day: 'wed', isOpen: true, openTime: '08:00', closeTime: '20:00' },
        { day: 'thu', isOpen: true, openTime: '08:00', closeTime: '20:00' },
        { day: 'fri', isOpen: true, openTime: '08:00', closeTime: '20:00' },
        { day: 'sat', isOpen: true, openTime: '08:00', closeTime: '20:30' },
        { day: 'sun', isOpen: true, openTime: '09:00', closeTime: '18:00' },
      ],
      aboutStory:
        'Founded in Pala, Kottayam, ABC Car Wash brings studio-grade snow foam washing, interior sanitization, and ceramic protection to everyday commuters and enthusiasts across central Kerala.',
      aboutValues: [
        'pH-neutral snow foam safe for every clear coat',
        'Two-bucket & fresh microfibre towel protocol per car',
        'Instant WhatsApp Ready-for-Pickup alerts — zero waiting calls',
        'Transparent GST billing with UPI QR at the bay',
      ],
      holdToConfirmReady: false,
      readyUndoDelaySeconds: 8,
      dailyReportTime: '20:30',
    });
  }

  // 3. Permissions & Roles
  const permMap = new Map<string, string>();
  for (const key of ALL_PERMISSIONS) {
    const existing = await db.select().from(permissions).where(eq(permissions.key, key)).limit(1);
    if (existing[0]) {
      permMap.set(key, existing[0].id);
    } else {
      const [inserted] = await db
        .insert(permissions)
        .values({
          key,
          module: key.split(':')[0] ?? 'core',
          description: `Permission for ${key}`,
        })
        .returning();
      permMap.set(key, inserted!.id);
    }
  }

  const roleMap = new Map<RoleSlug, string>();
  const roleDefs: Array<{ slug: RoleSlug; name: string; description: string }> = [
    { slug: ROLE_SLUGS.OWNER, name: 'Owner', description: 'Complete business & financial control' },
    { slug: ROLE_SLUGS.MANAGER, name: 'Manager', description: 'Operational & limited finance bundle' },
    { slug: ROLE_SLUGS.STAFF, name: 'Staff', description: 'Mobile-first bay & wash operations' },
  ];

  for (const def of roleDefs) {
    const existing = await db.select().from(roles).where(eq(roles.slug, def.slug)).limit(1);
    let roleId = existing[0]?.id;
    if (!roleId) {
      const [inserted] = await db.insert(roles).values(def).returning();
      roleId = inserted!.id;
    }
    roleMap.set(def.slug, roleId);

    for (const permKey of DEFAULT_ROLE_PERMISSIONS[def.slug]) {
      const permId = permMap.get(permKey);
      if (permId) {
        await db
          .insert(rolePermissions)
          .values({ roleId, permissionId: permId })
          .onConflictDoNothing();
      }
    }
  }

  // 4. Users & Employees
  const existingUsers = await db.select().from(users).where(eq(users.branchId, branch.id));
  if (existingUsers.length > 0) {
    const owner = existingUsers.find((u) => u.email === 'owner@sudsflow.in') ?? existingUsers[0]!;
    const staff = existingUsers.find((u) => u.email === 'staff1@sudsflow.in') ?? existingUsers[0]!;
    return { branchId: branch.id, ownerUserId: owner.id, staffUserId: staff.id };
  }

  const ownerHash = await argon2.hash('Owner@1234');
  const managerHash = await argon2.hash('Manager@1234');
  const staffHash = await argon2.hash('Staff@1234');

  const [ownerUser] = await db
    .insert(users)
    .values({
      branchId: branch.id,
      roleId: roleMap.get(ROLE_SLUGS.OWNER)!,
      fullName: 'Achudh Shaji',
      email: 'owner@sudsflow.in',
      phone: '+919847000001',
      passwordHash: ownerHash,
      mustChangePassword: false,
    })
    .returning();

  const achudhHash = await argon2.hash('Achudh@2005');
  await db
    .insert(users)
    .values({
      branchId: branch.id,
      roleId: roleMap.get(ROLE_SLUGS.OWNER)!,
      fullName: 'Achudh Shaji',
      email: 'achudhshaji@gmail.com',
      phone: '+919847000099',
      passwordHash: achudhHash,
      mustChangePassword: false,
    })
    .onConflictDoNothing();

  const [managerUser] = await db
    .insert(users)
    .values({
      branchId: branch.id,
      roleId: roleMap.get(ROLE_SLUGS.MANAGER)!,
      fullName: 'Jithin Thomas',
      email: 'manager@sudsflow.in',
      phone: '+919847000002',
      passwordHash: managerHash,
      mustChangePassword: false,
    })
    .returning();

  const staffSeeds = [
    { name: 'Arun Kumar', email: 'staff1@sudsflow.in', phone: '+919847000003', desig: 'Lead Wash Specialist' },
    { name: 'Nikhil Nair', email: 'staff2@sudsflow.in', phone: '+919847000004', desig: 'Interior Detailer' },
    { name: 'Sreejith V', email: 'staff3@sudsflow.in', phone: '+919847000005', desig: 'Foam & Pressure Tech' },
    { name: 'Midhun Raj', email: 'staff4@sudsflow.in', phone: '+919847000006', desig: 'QC & Delivery Associate' },
    { name: 'Vishnu Prasad', email: 'staff5@sudsflow.in', phone: '+919847000007', desig: 'Wash Specialist' },
  ];

  const createdStaffUsers: Array<{ userId: string; name: string; phone: string; email: string; desig: string }> = [];
  for (const s of staffSeeds) {
    const [u] = await db
      .insert(users)
      .values({
        branchId: branch.id,
        roleId: roleMap.get(ROLE_SLUGS.STAFF)!,
        fullName: s.name,
        email: s.email,
        phone: s.phone,
        passwordHash: staffHash,
        mustChangePassword: false,
      })
      .returning();
    createdStaffUsers.push({ userId: u!.id, ...s });
  }

  const empList: string[] = [];
  const [mgrEmp] = await db
    .insert(employees)
    .values({
      branchId: branch.id,
      userId: managerUser!.id,
      employeeCode: 'EMP-002',
      fullName: managerUser!.fullName,
      phone: managerUser!.phone,
      email: managerUser!.email,
      joiningDate: '2025-01-15',
      designation: 'Floor Manager',
      baseSalaryPaise: 2600000,
      workingShift: '08:00 - 18:30',
    })
    .returning();
  empList.push(mgrEmp!.id);

  for (let i = 0; i < createdStaffUsers.length; i++) {
    const s = createdStaffUsers[i]!;
    const [emp] = await db
      .insert(employees)
      .values({
        branchId: branch.id,
        userId: s.userId,
        employeeCode: `EMP-00${i + 3}`,
        fullName: s.name,
        phone: s.phone,
        email: s.email,
        joiningDate: '2025-03-01',
        designation: s.desig,
        baseSalaryPaise: 1650000 + i * 100000,
        workingShift: '08:30 - 18:30',
      })
      .returning();
    empList.push(emp!.id);
  }

  // 5. Service Packages & Category Prices
  const pkgDefs = [
    {
      name: 'Express Foam Wash',
      slug: 'express-foam',
      description: 'High-pressure pre-rinse, pH-neutral snow foam, alloy cleaning, and microfibre dry.',
      includedServices: ['Snow Foam Bath', 'Wheel & Arch Blast', 'Microfibre Dry', 'Tyre Dressing'],
      estimatedMinutes: 30,
      basePricePaise: 39900,
      promoPricePaise: 34900,
      isFeatured: false,
    },
    {
      name: 'Complete Interior + Exterior',
      slug: 'complete-wash',
      description: 'Full exterior snow foam wash paired with deep cabin vacuuming, dashboard conditioning, and glass polish.',
      includedServices: ['Snow Foam Wash', 'Deep Cabin Vacuum', 'Mat Wash', 'Dashboard & Glass Polish', 'Tyre Shine'],
      estimatedMinutes: 50,
      basePricePaise: 59900,
      promoPricePaise: null,
      isFeatured: true,
    },
    {
      name: 'Studio Wax & Sanitize Spa',
      slug: 'wax-sanitize-spa',
      description: 'Carnauba spray wax gloss coat, AC vent steam sanitization, and underbody pressure rinse.',
      includedServices: ['Underbody Rinse', 'Carnauba Wax Coat', 'Steam Sanitization', 'Leather Care'],
      estimatedMinutes: 75,
      basePricePaise: 99900,
      promoPricePaise: 89900,
      isFeatured: false,
    },
    {
      name: 'Full Interior & Exterior Detailing',
      slug: 'full-detailing',
      description: 'Multi-stage paint decontamination, machine gloss enhancement, and deep upholstery extraction.',
      includedServices: ['Clay Bar Decon', '1-Step Machine Polish', 'Seat Extraction', 'Engine Bay Dress'],
      estimatedMinutes: 180,
      basePricePaise: 299900,
      promoPricePaise: null,
      isFeatured: false,
    },
  ];

  const pkgIds: string[] = [];
  for (let i = 0; i < pkgDefs.length; i++) {
    const p = pkgDefs[i]!;
    const [pkg] = await db
      .insert(servicePackages)
      .values({ ...p, branchId: branch.id, sortOrder: i + 1 })
      .returning();
    pkgIds.push(pkg!.id);

    const catMultipliers: Array<[string, number]> = [
      ['two_wheeler', 0.5],
      ['hatchback', 1.0],
      ['sedan', 1.15],
      ['suv', 1.35],
      ['muv', 1.4],
      ['pickup', 1.5],
    ];
    for (const [cat, mult] of catMultipliers) {
      await db.insert(packagePricesByCategory).values({
        packageId: pkg!.id,
        vehicleCategory: cat,
        pricePaise: Math.round((p.basePricePaise * mult) / 100) * 100,
      });
    }
  }

  // 6. Default Quality Checklist Items
  const qcLabels = [
    'Exterior paintwork streak-free & dry',
    'Windshield, mirrors & side glass spotless',
    'Interior carpets & seats vacuumed cleanly',
    'Dashboard, vents & door pads dust-free',
    'Wheels, arches & tyres dressed evenly',
    'Customer valuables verified & intact',
  ];
  for (let i = 0; i < qcLabels.length; i++) {
    await db.insert(qualityChecklistItems).values({
      branchId: branch.id,
      label: qcLabels[i]!,
      sortOrder: i + 1,
    });
  }

  // 7. Demo Customers (60), Vehicles (100), Orders (300) for dev/demo
  const firstNames = ['Rahul', 'Anjali', 'Deepak', 'Meera', 'Suresh', 'Lakshmi', 'Vivek', 'Neha', 'Rohan', 'Kavya'];
  const lastNames = ['Menon', 'Nair', 'Kurian', 'Mathew', 'Pillai', 'Joseph', 'Varma', 'George', 'Krishnan', 'Thomas'];
  const brands = [
    ['Maruti Suzuki', 'Swift', 'hatchback'],
    ['Hyundai', 'Creta', 'suv'],
    ['Honda', 'City', 'sedan'],
    ['Toyota', 'Innova Crysta', 'muv'],
    ['Tata', 'Nexon', 'suv'],
    ['Kia', 'Seltos', 'suv'],
    ['Mahindra', 'XUV700', 'suv'],
    ['Royal Enfield', 'Classic 350', 'two_wheeler'],
  ] as const;

  const customerRows: Array<{ id: string }> = [];
  for (let i = 0; i < 60; i++) {
    const fn = firstNames[i % firstNames.length]!;
    const ln = lastNames[Math.floor(i / 6) % lastNames.length]!;
    const phone = `+9198471${String(10000 + i).slice(-5)}`;
    const [cust] = await db
      .insert(customers)
      .values({
        branchId: branch.id,
        customerCode: `CUST-${String(i + 1).padStart(4, '0')}`,
        fullName: `${fn} ${ln}`,
        phone,
        whatsappNumber: phone,
        preferredLanguage: i % 3 === 0 ? 'ml' : 'en',
        segment: i < 10 ? 'vip' : i < 35 ? 'regular' : 'new',
        totalVisits: (i % 8) + 1,
        totalSpentPaise: ((i % 8) + 1) * 59900,
        lastVisitAt: new Date(Date.now() - (i % 30) * 86400000),
      })
      .returning();
    customerRows.push(cust!);
    await db.insert(customerConsents).values({
      branchId: branch.id,
      customerId: cust!.id,
      transactionalWhatsapp: true,
      marketingWhatsapp: i % 10 !== 0,
      marketingOptInAt: new Date(),
    });
  }

  const vehicleRows: Array<{ id: string; customerId: string }> = [];
  for (let i = 0; i < 100; i++) {
    const cust = customerRows[i % customerRows.length]!;
    const [brand, model, category] = brands[i % brands.length]!;
    const district = ['05', '07', '01', '35', '36'][i % 5]!;
    const series = ['AB', 'CD', 'EF', 'GH', 'KL'][Math.floor(i / 20) % 5]!;
    const plateRaw = `KL${district}${series}${1000 + i}`;
    const [veh] = await db
      .insert(vehicles)
      .values({
        branchId: branch.id,
        customerId: cust.id,
        plateNumber: plateRaw,
        plateFormatted: formatIndianPlate(plateRaw),
        brand,
        model,
        category,
        color: ['Pearl White', 'Silver', 'Ocean Blue', 'Midnight Black', 'Red'][i % 5],
      })
      .returning();
    vehicleRows.push({ id: veh!.id, customerId: cust.id });
  }

  for (let i = 0; i < 300; i++) {
    const veh = vehicleRows[i % vehicleRows.length]!;
    const pkgId = pkgIds[i % pkgIds.length]!;
    const createdAt = new Date(Date.now() - (i % 30) * 86400000 - (i % 10) * 3600000);
    const isCompleted = i >= 12;
    const status = isCompleted
      ? 'delivered'
      : (['received', 'waiting', 'washing_started', 'quality_check', 'ready_for_pickup'][i % 5] as string);
    const totalPaise = 59900;
    const [order] = await db
      .insert(serviceOrders)
      .values({
        branchId: branch.id,
        orderNumber: `ORD-26-${String(i + 1).padStart(4, '0')}`,
        customerId: veh.customerId,
        vehicleId: veh.id,
        packageId: pkgId,
        status,
        bayNumber: `Bay ${(i % 4) + 1}`,
        keyTagNumber: `KT-${(i % 20) + 1}`,
        statusToken: `tok_${branch.code.toLowerCase()}_${i + 1}_${Math.random().toString(36).slice(2, 10)}`,
        subtotalPaise: totalPaise,
        totalPaise,
        createdByUserId: ownerUser!.id,
        createdAt,
        completedAt: isCompleted ? createdAt : null,
        deliveredAt: isCompleted ? createdAt : null,
      })
      .returning();

    if (isCompleted && i < 150) {
      await db.insert(payments).values({
        branchId: branch.id,
        orderId: order!.id,
        customerId: veh.customerId,
        amountPaise: totalPaise,
        method: i % 2 === 0 ? 'upi' : 'cash',
        status: 'completed',
        paidAt: createdAt,
      });
    }
  }

  // 8. 1 month of historical attendance (yesterday back 26 days) & sample expenses
  for (let d = 1; d <= 26; d++) {
    const dateObj = new Date(Date.now() - d * 86400000);
    const workDate = dateObj.toISOString().slice(0, 10);
    for (const empId of empList) {
      await db
        .insert(attendance)
        .values({
          branchId: branch.id,
          employeeId: empId,
          workDate,
          checkInAt: new Date(`${workDate}T08:30:00+05:30`),
          checkOutAt: new Date(`${workDate}T18:30:00+05:30`),
          status: 'present',
        })
        .onConflictDoNothing();
    }
  }

  const [chemCat] = await db
    .insert(expenseCategories)
    .values({ branchId: branch.id, name: 'Chemicals & Consumables', isDirectCost: true })
    .returning();
  await db.insert(expenses).values({
    branchId: branch.id,
    categoryId: chemCat!.id,
    amountPaise: 450000,
    description: 'Snow foam 25L drum & microfibre cloth pack',
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'upi',
    vendor: 'Kerala Auto Detailing Supplies',
    createdByUserId: ownerUser!.id,
  });

  // Clean placeholder session import reference
  void userSessions;

  return {
    branchId: branch.id,
    ownerUserId: ownerUser!.id,
    staffUserId: createdStaffUsers[0]!.userId,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runMigrations()
    .then(() => seedDatabase())
    .then(async (res) => {
      logger.info(res, 'Seed completed successfully');
      await closeDb();
    })
    .catch(async (err) => {
      logger.error({ err }, 'Seed failed');
      await closeDb();
      process.exit(1);
    });
}
