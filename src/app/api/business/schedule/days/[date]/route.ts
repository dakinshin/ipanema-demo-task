import { NextRequest, NextResponse } from 'next/server';
import { DayStatus, SlotStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireBusiness } from '@/lib/business';
import { jsonError } from '@/lib/api';
import { syncBusinessSchedule } from '@/lib/schedule';

const schema = z.object({
  status: z.enum(['WORKING', 'DAY_OFF']),
  note: z.string().trim().max(300).optional(),
});

type Params = { params: Promise<{ date: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { business } = await requireBusiness(request);
    const { date } = await params;
    const input = schema.parse(await request.json());
    const dateValue = new Date(`${date}T00:00:00.000Z`);
    const day = await prisma.scheduleDay.findUnique({
      where: { businessId_date: { businessId: business.id, date: dateValue } },
    });
    if (!day) throw new Error('День не найден');

    if (input.status === DayStatus.DAY_OFF) {
      const confirmed = await prisma.booking.count({
        where: { slot: { scheduleDayId: day.id }, status: 'CONFIRMED' },
      });
      if (confirmed > 0) throw new Error('Нельзя закрыть день, в котором уже есть подтверждённые записи');

      await prisma.$transaction([
        prisma.scheduleDay.update({
          where: { id: day.id },
          data: { status: DayStatus.DAY_OFF, note: input.note, isOverride: true },
        }),
        prisma.scheduleSlot.updateMany({
          where: { scheduleDayId: day.id, bookedCount: 0 },
          data: { status: SlotStatus.CLOSED },
        }),
      ]);
    } else {
      await prisma.scheduleDay.update({
        where: { id: day.id },
        data: { status: DayStatus.WORKING, note: input.note, isOverride: false },
      });
      await syncBusinessSchedule(business.id);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
