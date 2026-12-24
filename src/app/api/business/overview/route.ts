import { NextRequest, NextResponse } from 'next/server';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { prisma } from '@/lib/prisma';
import { requireBusiness } from '@/lib/business';
import { jsonError } from '@/lib/api';
import { syncBusinessSchedule } from '@/lib/schedule';

dayjs.extend(utc);
dayjs.extend(timezone);

export async function GET(request: NextRequest) {
  try {
    const { business } = await requireBusiness(request);
    await syncBusinessSchedule(business.id, 120);

    const now = new Date();
    const todayStart = dayjs().tz(business.timezone).startOf('day');
    const chartStartKey = todayStart.subtract(13, 'day').format('YYYY-MM-DD');

    const [
      upcomingBookings,
      pastBookings,
      cancelledBookings,
      templates,
      upcomingSessions,
      chartBookings,
      calendarSlots,
      futureSessionGroups,
      bookedTemplateIds,
      placementTotals,
      recentRegistrations,
    ] = await Promise.all([
      prisma.booking.count({
        where: { businessId: business.id, status: 'CONFIRMED', slot: { startsAt: { gte: now } } },
      }),
      prisma.booking.count({
        where: {
          businessId: business.id,
          status: { not: 'CANCELLED' },
          slot: { startsAt: { lt: now } },
        },
      }),
      prisma.booking.count({ where: { businessId: business.id, status: 'CANCELLED' } }),
      prisma.scheduleTemplate.count({ where: { businessId: business.id, isActive: true } }),
      prisma.scheduleSlot.count({
        where: { businessId: business.id, status: 'AVAILABLE', startsAt: { gte: now } },
      }),
      prisma.booking.findMany({
        where: {
          businessId: business.id,
          status: 'CONFIRMED',
          createdAt: { gte: todayStart.subtract(13, 'day').utc().toDate() },
        },
        select: { createdAt: true },
      }),
      prisma.scheduleSlot.findMany({
        where: {
          businessId: business.id,
          status: 'AVAILABLE',
          startsAt: {
            gte: todayStart.utc().toDate(),
            lte: todayStart.add(120, 'day').endOf('day').utc().toDate(),
          },
        },
        include: {
          bookings: {
            where: { status: 'CONFIRMED' },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              phone: true,
              status: true,
            },
          },
        },
        orderBy: { startsAt: 'asc' },
      }),
      prisma.sessionGroup.findMany({
        where: { businessId: business.id, startsAt: { gte: now } },
        include: { slots: { select: { bookedCount: true } } },
      }),
      prisma.scheduleSlot.findMany({
        where: {
          businessId: business.id,
          templateId: { not: null },
          startsAt: { gte: now },
          bookedCount: { gt: 0 },
        },
        distinct: ['templateId'],
        select: { templateId: true },
      }),
      prisma.scheduleSlot.aggregate({
        where: { businessId: business.id, status: 'AVAILABLE', startsAt: { gte: now } },
        _sum: { capacity: true, bookedCount: true },
      }),
      prisma.booking.findMany({
        where: { businessId: business.id, status: 'CONFIRMED' },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { slot: true },
      }),
    ]);

    const registrationCounts = new Map<string, number>();
    for (const booking of chartBookings) {
      const key = dayjs(booking.createdAt).tz(business.timezone).format('YYYY-MM-DD');
      registrationCounts.set(key, (registrationCounts.get(key) ?? 0) + 1);
    }

    const groupsWithRegistrations = futureSessionGroups.filter((group) =>
      group.slots.some((slot) => slot.bookedCount > 0),
    ).length;
    const classesWithRegistrations = bookedTemplateIds.length + groupsWithRegistrations;
    const classesWithoutRegistrations =
      templates -
      bookedTemplateIds.length +
      futureSessionGroups.length -
      groupsWithRegistrations;
    const occupiedSeats = placementTotals._sum.bookedCount ?? 0;
    const totalSeats = placementTotals._sum.capacity ?? 0;

    const registrationsByDay = Array.from({ length: 14 }, (_, index) => {
      const date = todayStart.subtract(13 - index, 'day');
      const key = date.format('YYYY-MM-DD');
      return {
        date: date.format('DD.MM'),
        fullDate: key,
        registrations: registrationCounts.get(key) ?? 0,
      };
    }).filter((item) => item.fullDate >= chartStartKey);

    return NextResponse.json({
      business: {
        id: business.id,
        name: business.name,
        slug: business.slug,
        timezone: business.timezone,
        publicUrl: `${process.env.APP_URL || 'http://localhost:3000'}/b/${business.slug}`,
      },
      stats: { upcomingBookings, pastBookings, cancelledBookings, upcomingSessions },
      analytics: {
        registrationsByDay,
        classBreakdown: [
          { name: 'Сессии с регистрациями', value: classesWithRegistrations, color: 'orange.6' },
          { name: 'Сессии без регистраций', value: classesWithoutRegistrations, color: 'gray.4' },
        ],
        placementBreakdown: [
          { name: 'Места с регистрацией', value: occupiedSeats, color: 'orange.6' },
          { name: 'Свободные места', value: Math.max(0, totalSeats - occupiedSeats), color: 'gray.4' },
        ],
      },
      today: {
        date: todayStart.format('YYYY-MM-DD'),
      },
      calendarSlots: calendarSlots.map((slot) => ({
        id: slot.id,
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
        format: slot.format,
        capacity: slot.capacity,
        bookedCount: slot.bookedCount,
        note: slot.note,
        templateId: slot.templateId,
        sessionGroupId: slot.sessionGroupId,
        bookedClients: slot.bookings,
      })),
      recentRegistrations: recentRegistrations.map((booking) => ({
        id: booking.id,
        createdAt: booking.createdAt.toISOString(),
        startsAt: booking.slot.startsAt.toISOString(),
        firstName: booking.firstName,
        lastName: booking.lastName,
        phone: booking.phone,
        format: booking.slot.format,
      })),
    });
  } catch (error) {
    return jsonError(error);
  }
}
