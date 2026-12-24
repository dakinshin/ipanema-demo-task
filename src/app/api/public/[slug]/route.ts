import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { jsonError } from '@/lib/api';
import { schedulePrismaInclude, serializeScheduleDay, syncBusinessSchedule } from '@/lib/schedule';

type Params = { params: Promise<{ slug: string }> };

export async function GET(_: Request, { params }: Params) {
  try {
    const { slug } = await params;
    const business = await prisma.business.findFirst({
      where: { slug, deletedAt: null, isActive: true },
    });
    if (!business) throw new Error('Календарь не найден или бизнес заблокирован');

    await syncBusinessSchedule(business.id, 120);
    const days = await prisma.scheduleDay.findMany({
      where: {
        businessId: business.id,
        date: { gte: new Date() },
        status: 'WORKING',
      },
      include: schedulePrismaInclude,
      orderBy: { date: 'asc' },
      take: 90,
    });

    const now = Date.now();

    return NextResponse.json({
      business: {
        id: business.id,
        name: business.name,
        slug: business.slug,
        address: business.address,
        timezone: business.timezone,
      },
      days: days
        .map(serializeScheduleDay)
        .map((day) => ({
          ...day,
          slots: day.slots.filter((slot) => new Date(slot.startsAt).getTime() > now),
        }))
        .filter((day) => day.slots.length > 0),
    });
  } catch (error) {
    return jsonError(error);
  }
}
