import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { BookingFormat, DayStatus, Prisma, SessionGroupMode, SlotStatus } from '@prisma/client';
import { prisma } from './prisma';

dayjs.extend(utc);
dayjs.extend(timezone);

function parseTime(value: string) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function addMinutesToTime(value: string, minutesToAdd: number) {
  const total = parseTime(value) + minutesToAdd;
  const hours = Math.floor(total / 60)
    .toString()
    .padStart(2, '0');
  const minutes = (total % 60).toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

function dateValue(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}

function slotDate(date: string, time: string, timezoneName: string) {
  return dayjs.tz(`${date} ${time}`, timezoneName).utc().toDate();
}

function canonicalEntries(entries: Array<{ date: string; startTime: string }>) {
  return entries.map((entry) => `${entry.date}T${entry.startTime}`).sort().join('|');
}

export async function syncBusinessSchedule(businessId: string, daysAhead = 90) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    include: { templates: { where: { isActive: true } } },
  });

  if (!business || business.deletedAt) return;

  const today = dayjs().tz(business.timezone).startOf('day');

  for (let offset = 0; offset < daysAhead; offset += 1) {
    const date = today.add(offset, 'day');
    const currentDateKey = date.format('YYYY-MM-DD');
    const currentDateValue = dateValue(currentDateKey);
    const existingDay = await prisma.scheduleDay.findUnique({
      where: { businessId_date: { businessId, date: currentDateValue } },
      include: { slots: { include: { bookings: { where: { status: 'CONFIRMED' } } } } },
    });

    if (existingDay?.isOverride) continue;

    const templates = business.templates.filter((template) => {
      const from = template.validFrom.getTime();
      const to = template.validTo.getTime();
      return (
        template.weekday === date.day() &&
        currentDateValue.getTime() >= from &&
        currentDateValue.getTime() <= to
      );
    });

    const day = await prisma.scheduleDay.upsert({
      where: { businessId_date: { businessId, date: currentDateValue } },
      create: {
        businessId,
        date: currentDateValue,
        status: templates.length ? DayStatus.WORKING : DayStatus.DAY_OFF,
      },
      update: {
        status: templates.length ? DayStatus.WORKING : DayStatus.DAY_OFF,
        isOverride: false,
      },
    });

    const desiredStarts = new Set<string>();

    for (const template of templates) {
      const startsAt = slotDate(currentDateKey, template.startTime, business.timezone);
      desiredStarts.add(startsAt.toISOString());

      await prisma.scheduleSlot.upsert({
        where: { businessId_startsAt: { businessId, startsAt } },
        create: {
          businessId,
          scheduleDayId: day.id,
          startsAt,
          endsAt: dayjs(startsAt).add(60, 'minute').toDate(),
          format: template.format,
          capacity: Math.max(1, template.capacity),
          note: template.note,
          status: SlotStatus.AVAILABLE,
          templateId: template.id,
          sessionGroupId: null,
        },
        update: {
          scheduleDayId: day.id,
          endsAt: dayjs(startsAt).add(60, 'minute').toDate(),
          format: template.format,
          capacity: Math.max(template.capacity, 1),
          note: template.note,
          status: SlotStatus.AVAILABLE,
          templateId: template.id,
          sessionGroupId: null,
        },
      });
    }

    for (const slot of existingDay?.slots ?? []) {
      if (desiredStarts.has(slot.startsAt.toISOString())) continue;
      if (slot.bookings.length > 0 || slot.bookedCount > 0) {
        await prisma.scheduleSlot.update({
          where: { id: slot.id },
          data: { status: SlotStatus.CLOSED },
        });
      } else {
        await prisma.scheduleSlot.delete({ where: { id: slot.id } });
      }
    }
  }
}

export async function createDatedSessions(
  businessId: string,
  entries: Array<{ date: string; startTime: string }>,
  format: BookingFormat,
  capacity: number,
  sessionGroupId?: string,
  note?: string | null,
) {
  const business = await prisma.business.findUnique({ where: { id: businessId } });
  if (!business || business.deletedAt) throw new Error('Бизнес не найден');

  const grouped = new Map<string, Set<string>>();
  for (const entry of entries) {
    if (!grouped.has(entry.date)) grouped.set(entry.date, new Set());
    grouped.get(entry.date)!.add(entry.startTime);
  }

  for (const [date, times] of grouped) {
    const dayDate = dateValue(date);
    const day = await prisma.scheduleDay.upsert({
      where: { businessId_date: { businessId, date: dayDate } },
      create: {
        businessId,
        date: dayDate,
        status: DayStatus.WORKING,
        isOverride: true,
      },
      update: {
        status: DayStatus.WORKING,
        isOverride: true,
      },
    });

    for (const startTime of times) {
      const startsAt = slotDate(date, startTime, business.timezone);
      await prisma.scheduleSlot.upsert({
        where: { businessId_startsAt: { businessId, startsAt } },
        create: {
          businessId,
          scheduleDayId: day.id,
          startsAt,
          endsAt: dayjs(startsAt).add(60, 'minute').toDate(),
          format,
          capacity: Math.max(1, capacity),
          note: note?.trim() || null,
          status: SlotStatus.AVAILABLE,
          templateId: null,
          sessionGroupId: sessionGroupId ?? null,
        },
        update: {
          scheduleDayId: day.id,
          endsAt: dayjs(startsAt).add(60, 'minute').toDate(),
          format,
          capacity: Math.max(1, capacity),
          note: note?.trim() || null,
          status: SlotStatus.AVAILABLE,
          templateId: null,
          sessionGroupId: sessionGroupId ?? null,
        },
      });
    }
  }
}

export async function createDatedSessionGroup(
  businessId: string,
  entries: Array<{ date: string; startTime: string }>,
  format: BookingFormat,
  capacity: number,
  note?: string,
) {
  const business = await prisma.business.findUnique({ where: { id: businessId } });
  if (!business || business.deletedAt) throw new Error('Бизнес не найден');

  const startsAtValues = entries.map((entry) =>
    slotDate(entry.date, entry.startTime, business.timezone).getTime(),
  );
  const startsAt = new Date(Math.min(...startsAtValues));
  const mode = entries.length === 1 ? SessionGroupMode.SINGLE : SessionGroupMode.FLEXIBLE;
  const group = await prisma.sessionGroup.create({
    data: {
      businessId,
      mode,
      format,
      capacity: format === BookingFormat.GROUP ? Math.max(1, capacity) : 1,
      note: note?.trim() || null,
      startsAt,
      entries,
    },
  });

  await createDatedSessions(businessId, entries, format, capacity, group.id, note);
  return group;
}

export async function replaceDatedSessionGroup(
  groupId: string,
  businessId: string,
  entries: Array<{ date: string; startTime: string }>,
  format: BookingFormat,
  capacity: number,
  note?: string,
) {
  const business = await prisma.business.findUnique({ where: { id: businessId } });
  if (!business || business.deletedAt) throw new Error('Бизнес не найден');

  const group = await prisma.sessionGroup.findFirst({
    where: { id: groupId, businessId },
  });
  if (!group) throw new Error('Занятие не найдено');

  const slots = await prisma.scheduleSlot.findMany({
    where: { sessionGroupId: groupId, businessId },
  });
  const bookedCount = Math.max(0, ...slots.map((slot) => slot.bookedCount));
  if (bookedCount > 0) {
    const currentEntries = group.entries as Array<{ date: string; startTime: string }>;
    if (
      canonicalEntries(currentEntries) !== canonicalEntries(entries) ||
      group.format !== format
    ) {
      throw new Error('Для занятия с записями можно изменить только примечание и количество мест');
    }
    if (capacity < bookedCount) {
      throw new Error(`Нельзя уменьшить вместимость ниже числа записанных участников (${bookedCount})`);
    }
  }

  const startsAtValues = entries.map((entry) =>
    slotDate(entry.date, entry.startTime, business.timezone).getTime(),
  );
  const startsAt = new Date(Math.min(...startsAtValues));
  const mode = entries.length === 1 ? SessionGroupMode.SINGLE : SessionGroupMode.FLEXIBLE;

  await prisma.$transaction(async (tx) => {
    await tx.scheduleSlot.deleteMany({ where: { sessionGroupId: groupId, bookedCount: 0 } });
    await tx.sessionGroup.update({
      where: { id: groupId },
      data: {
        mode,
        format,
        capacity: format === BookingFormat.GROUP ? Math.max(1, capacity) : 1,
        note: note?.trim() || null,
        startsAt,
        entries,
      },
    });
  });

  await createDatedSessions(businessId, entries, format, capacity, groupId, note);
  return prisma.sessionGroup.findUnique({ where: { id: groupId } });
}

export async function createRecurringSession(
  businessId: string,
  data: {
    weekday: number;
    startDate: string;
    endDate: string;
    startTime: string;
    note?: string;
    format: BookingFormat;
    capacity: number;
  },
) {
  return prisma.scheduleTemplate.create({
    data: {
      businessId,
      weekday: data.weekday,
      startTime: data.startTime,
      endTime: addMinutesToTime(data.startTime, 60),
      validFrom: dateValue(data.startDate),
      validTo: dateValue(data.endDate),
      note: data.note?.trim() || null,
      format: data.format,
      capacity: data.format === BookingFormat.GROUP ? Math.max(1, data.capacity) : 1,
    },
  });
}

export function serializeScheduleDay(day: {
  id: string;
  date: Date;
  status: DayStatus;
  note: string | null;
  slots: Array<{
    id: string;
    startsAt: Date;
    endsAt: Date;
    format: BookingFormat;
    capacity: number;
    bookedCount: number;
    note: string | null;
    status: SlotStatus;
    templateId: string | null;
    sessionGroupId: string | null;
    bookings: Array<{
      id: string;
      firstName: string;
      lastName: string;
      phone: string;
      status: string;
    }>;
  }>;
}) {
  return {
    id: day.id,
    date: day.date.toISOString().slice(0, 10),
    status: day.status,
    note: day.note,
    slots: day.slots.map((slot) => ({
      id: slot.id,
      startsAt: slot.startsAt.toISOString(),
      endsAt: slot.endsAt.toISOString(),
      format: slot.format,
      capacity: slot.capacity,
      bookedCount: slot.bookedCount,
      note: slot.note,
      available: slot.status === SlotStatus.AVAILABLE && slot.bookedCount < slot.capacity,
      templateId: slot.templateId,
      sessionGroupId: slot.sessionGroupId,
      bookedClients: slot.bookings.map((booking) => ({
        id: booking.id,
        firstName: booking.firstName,
        lastName: booking.lastName,
        phone: booking.phone,
        status: booking.status,
      })),
    })),
  };
}

export const schedulePrismaInclude = {
  slots: {
    where: {
      status: SlotStatus.AVAILABLE,
    },
    orderBy: { startsAt: 'asc' as const },
    include: {
      bookings: {
        where: { status: 'CONFIRMED' },
        select: { id: true, firstName: true, lastName: true, phone: true, status: true },
      },
    },
  },
} satisfies Prisma.ScheduleDayInclude;
