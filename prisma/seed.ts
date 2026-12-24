import { BookingFormat, PrismaClient, Realm } from '@prisma/client';
import { createDatedSessionGroup, syncBusinessSchedule } from '../src/lib/schedule';

const prisma = new PrismaClient();

async function main() {
  const platform = await prisma.account.upsert({
    where: { realm_phone: { realm: Realm.PLATFORM, phone: '+79990000000' } },
    update: { firstName: 'Платформенный', lastName: 'Администратор', status: 'ACTIVE' },
    create: {
      realm: Realm.PLATFORM,
      phone: '+79990000000',
      firstName: 'Платформенный',
      lastName: 'Администратор',
    },
  });

  const owner = await prisma.account.upsert({
    where: { realm_phone: { realm: Realm.BUSINESS, phone: '+79991111111' } },
    update: { firstName: 'Анна', lastName: 'Владелец', status: 'ACTIVE' },
    create: {
      realm: Realm.BUSINESS,
      phone: '+79991111111',
      firstName: 'Анна',
      lastName: 'Владелец',
    },
  });

  const client = await prisma.account.upsert({
    where: { realm_phone: { realm: Realm.CLIENT, phone: '+79992222222' } },
    update: { firstName: 'Иван', lastName: 'Клиент', status: 'ACTIVE' },
    create: {
      realm: Realm.CLIENT,
      phone: '+79992222222',
      firstName: 'Иван',
      lastName: 'Клиент',
    },
  });

  const business = await prisma.business.upsert({
    where: { slug: 'demo-studio' },
    update: { name: 'Demo Studio', address: 'Москва, ул. Тверская, 1', isActive: true, deletedAt: null },
    create: {
      name: 'Demo Studio',
      slug: 'demo-studio',
      address: 'Москва, ул. Тверская, 1',
      timezone: 'Europe/Moscow',
    },
  });

  await prisma.businessMember.upsert({
    where: { businessId_accountId: { businessId: business.id, accountId: owner.id } },
    update: { role: 'OWNER' },
    create: { businessId: business.id, accountId: owner.id, role: 'OWNER' },
  });

  await prisma.booking.deleteMany({ where: { businessId: business.id } });
  await prisma.sessionGroup.deleteMany({ where: { businessId: business.id } });
  await prisma.scheduleDay.deleteMany({ where: { businessId: business.id } });
  await prisma.scheduleTemplate.deleteMany({ where: { businessId: business.id } });
  const today = new Date();
  const validFrom = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const validTo = new Date(validFrom);
  validTo.setUTCDate(validTo.getUTCDate() + 120);

  await prisma.scheduleTemplate.createMany({
    data: [
      { businessId: business.id, weekday: 1, startTime: '10:00', endTime: '11:00', validFrom, validTo, format: BookingFormat.INDIVIDUAL, capacity: 1 },
      { businessId: business.id, weekday: 2, startTime: '12:00', endTime: '13:00', validFrom, validTo, format: BookingFormat.INDIVIDUAL, capacity: 1 },
      { businessId: business.id, weekday: 3, startTime: '18:00', endTime: '19:00', validFrom, validTo, note: 'Brazilian Zouk', format: BookingFormat.GROUP, capacity: 5 },
      { businessId: business.id, weekday: 4, startTime: '15:00', endTime: '16:00', validFrom, validTo, format: BookingFormat.INDIVIDUAL, capacity: 1 },
      { businessId: business.id, weekday: 5, startTime: '11:00', endTime: '12:00', validFrom, validTo, format: BookingFormat.INDIVIDUAL, capacity: 1 },
      { businessId: business.id, weekday: 6, startTime: '13:00', endTime: '14:00', validFrom, validTo, format: BookingFormat.GROUP, capacity: 8 },
    ],
  });

  await syncBusinessSchedule(business.id, 120);

  const clientNames = [
    ['Иван', 'Клиент'],
    ['Мария', 'Смирнова'],
    ['Алексей', 'Петров'],
    ['Ольга', 'Иванова'],
    ['Дмитрий', 'Соколов'],
    ['Екатерина', 'Кузнецова'],
    ['Сергей', 'Попов'],
    ['Наталья', 'Волкова'],
    ['Михаил', 'Орлов'],
    ['Анна', 'Морозова'],
    ['Павел', 'Лебедев'],
    ['Татьяна', 'Новикова'],
  ];

  const demoClients = [client];
  for (let index = 0; index < clientNames.length; index += 1) {
    const [firstName, lastName] = clientNames[index];
    demoClients.push(
      await prisma.account.upsert({
        where: {
          realm_phone: {
            realm: Realm.CLIENT,
            phone: `+79992222${String(index + 1).padStart(3, '0')}`,
          },
        },
        update: { firstName, lastName, status: 'ACTIVE' },
        create: {
          realm: Realm.CLIENT,
          phone: `+79992222${String(index + 1).padStart(3, '0')}`,
          firstName,
          lastName,
        },
      }),
    );
  }

  const rangeEnd = new Date(Date.UTC(today.getUTCFullYear() + (today.getUTCMonth() === 11 ? 1 : 0), 0, 20));
  const dailySessionSlots = [];
  const individualSessionSlots = [];
  const lessonNames = ['Bachata', 'Lambada', 'Brazilian Zouk', 'Свадебный танец'];
  let dayCursor = 0;

  for (let cursor = new Date(validFrom); cursor <= rangeEnd; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const date = cursor.toISOString().slice(0, 10);
    const bookedGroup = await createDatedSessionGroup(
      business.id,
      [{ date, startTime: '19:30' }],
      BookingFormat.GROUP,
      10,
      dayCursor % 4 === 3 ? undefined : lessonNames[dayCursor % lessonNames.length],
    );
    const bookedSlot = await prisma.scheduleSlot.findFirst({
      where: { sessionGroupId: bookedGroup.id },
    });
    if (bookedSlot) dailySessionSlots.push(bookedSlot);

    await createDatedSessionGroup(
      business.id,
      [{ date, startTime: '09:30' }],
      BookingFormat.GROUP,
      10,
    );

    const individualGroup = await createDatedSessionGroup(
      business.id,
      [{ date, startTime: '12:30' }],
      BookingFormat.INDIVIDUAL,
      1,
      dayCursor % 3 === 0 ? lessonNames[(dayCursor + 1) % lessonNames.length] : undefined,
    );
    const individualSlot = await prisma.scheduleSlot.findFirst({
      where: { sessionGroupId: individualGroup.id },
    });
    if (individualSlot) individualSessionSlots.push(individualSlot);
    dayCursor += 1;
  }

  const registrationShape = [1, 2, 3, 5, 8, 11, 14, 16, 14, 10, 7, 4, 2, 1];
  let bookingIndex = 0;

  for (let dayIndex = 0; dayIndex < registrationShape.length; dayIndex += 1) {
    const registrationsForDay = registrationShape[dayIndex];
    for (let offset = 0; offset < registrationsForDay; offset += 1) {
      const slot = dailySessionSlots[bookingIndex % dailySessionSlots.length];
      const demoClient = demoClients[bookingIndex % demoClients.length];
      const createdAt = new Date(
        Date.now() - (13 - dayIndex) * 24 * 60 * 60 * 1000 - (offset % 8) * 60 * 60 * 1000,
      );

      await prisma.booking.create({
        data: {
          businessId: business.id,
          slotId: slot.id,
          clientAccountId: demoClient.id,
          firstName: demoClient.firstName,
          lastName: demoClient.lastName,
          phone: demoClient.phone,
          status: 'CONFIRMED',
          createdAt,
        },
      });
      await prisma.scheduleSlot.update({
        where: { id: slot.id },
        data: { bookedCount: { increment: 1 } },
      });
      bookingIndex += 1;
    }
  }

  for (let index = 0; index < individualSessionSlots.length; index += 2) {
    const slot = individualSessionSlots[index];
    const demoClient = demoClients[(index + 2) % demoClients.length];
    const createdAt = new Date(Date.now() - (20 + (index % 10)) * 24 * 60 * 60 * 1000 - (index % 5) * 60 * 60 * 1000);
    await prisma.booking.create({
      data: {
        businessId: business.id,
        slotId: slot.id,
        clientAccountId: demoClient.id,
        firstName: demoClient.firstName,
        lastName: demoClient.lastName,
        phone: demoClient.phone,
        status: 'CONFIRMED',
        createdAt,
      },
    });
    await prisma.scheduleSlot.update({
      where: { id: slot.id },
      data: { bookedCount: { increment: 1 } },
    });
  }

  for (let index = 0; index < 6; index += 1) {
    const slot = dailySessionSlots[index * 3 % dailySessionSlots.length];
    const demoClient = demoClients[(index + 4) % demoClients.length];
    const createdAt = new Date(Date.now() - (index * 2 + 1) * 24 * 60 * 60 * 1000);
    await prisma.booking.create({
      data: {
        businessId: business.id,
        slotId: slot.id,
        clientAccountId: demoClient.id,
        firstName: demoClient.firstName,
        lastName: demoClient.lastName,
        phone: demoClient.phone,
        status: 'CANCELLED',
        createdAt,
        cancelledAt: createdAt,
      },
    });
  }

  await prisma.auditLog.create({
    data: {
      actorAccountId: platform.id,
      action: 'system.seeded',
      entityType: 'System',
      entityId: 'seed',
      after: { businessSlug: business.slug },
    },
  });

  console.log('Seed complete');
  console.log('Platform:', platform.phone, 'OTP 0000');
  console.log('Business:', owner.phone, 'OTP 0000');
  console.log('Client:', client.phone, 'OTP 0000');
  console.log('Public calendar: /b/demo-studio');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
