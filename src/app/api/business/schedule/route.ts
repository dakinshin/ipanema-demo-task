import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireBusiness } from '@/lib/business';
import { jsonError } from '@/lib/api';
import { schedulePrismaInclude, serializeScheduleDay, syncBusinessSchedule } from '@/lib/schedule';

export async function GET(request: NextRequest) {
  try {
    const { business } = await requireBusiness(request);
    await syncBusinessSchedule(business.id, 120);

    const templates = await prisma.scheduleTemplate.findMany({
      where: { businessId: business.id },
      orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }],
    });
    const sessionGroups = await prisma.sessionGroup.findMany({
      where: { businessId: business.id, startsAt: { gte: new Date() } },
      orderBy: { startsAt: 'asc' },
    });
    const days = await prisma.scheduleDay.findMany({
      where: { businessId: business.id, date: { gte: new Date() } },
      include: schedulePrismaInclude,
      orderBy: { date: 'asc' },
      take: 90,
    });

    return NextResponse.json({
      business: { name: business.name, timezone: business.timezone },
      templates,
      sessionGroups,
      days: days.map(serializeScheduleDay),
    });
  } catch (error) {
    return jsonError(error);
  }
}
