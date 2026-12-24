import { NextRequest, NextResponse } from 'next/server';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { BookingFormat, DayStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireBusiness } from '@/lib/business';
import { jsonError } from '@/lib/api';
import { slotUpdateSchema } from '@/lib/validation';

dayjs.extend(utc);
dayjs.extend(timezone);

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { business } = await requireBusiness(request);
    const { id } = await params;
    const input = slotUpdateSchema.parse(await request.json());
    const capacity = input.format === BookingFormat.GROUP ? input.capacity : 1;

    const slot = await prisma.scheduleSlot.findFirst({
      where: { id, businessId: business.id },
      include: { scheduleDay: true },
    });
    if (!slot) throw new Error('Занятие не найдено');
    if (slot.bookedCount > capacity) {
      throw new Error(`Нельзя уменьшить вместимость ниже числа записанных участников (${slot.bookedCount})`);
    }

    const startsAt = dayjs.tz(`${input.date} ${input.startTime}`, business.timezone).utc().toDate();
    const currentDate = dayjs(slot.startsAt).tz(business.timezone).format('YYYY-MM-DD');
    const currentTime = dayjs(slot.startsAt).tz(business.timezone).format('HH:mm');
    if (
      slot.bookedCount > 0 &&
      (input.date !== currentDate || input.startTime !== currentTime || input.format !== slot.format)
    ) {
      throw new Error('Для занятия с записями можно изменить только примечание и количество мест');
    }
    const conflict = await prisma.scheduleSlot.findFirst({
      where: {
        businessId: business.id,
        startsAt,
        id: { not: id },
      },
    });
    if (conflict) throw new Error('На это время уже существует занятие');

    const dayDate = new Date(`${input.date}T00:00:00.000Z`);
    const day = await prisma.scheduleDay.upsert({
      where: { businessId_date: { businessId: business.id, date: dayDate } },
      create: {
        businessId: business.id,
        date: dayDate,
        status: DayStatus.WORKING,
        isOverride: true,
      },
      update: {
        status: DayStatus.WORKING,
        isOverride: true,
      },
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.scheduleDay.update({
        where: { id: slot.scheduleDayId },
        data: { isOverride: true },
      });
      return tx.scheduleSlot.update({
        where: { id },
        data: {
          scheduleDayId: day.id,
          startsAt,
          endsAt: dayjs(startsAt).add(60, 'minute').toDate(),
          format: input.format,
          capacity,
          note: input.note?.trim() || null,
        },
      });
    });

    return NextResponse.json({ slot: updated });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  try {
    const { business } = await requireBusiness(request);
    const { id } = await params;
    const slot = await prisma.scheduleSlot.findFirst({
      where: { id, businessId: business.id },
    });
    if (!slot) throw new Error('Занятие не найдено');
    if (slot.bookedCount > 0) {
      throw new Error('Нельзя удалить занятие, на которое уже есть записи');
    }
    await prisma.scheduleSlot.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
