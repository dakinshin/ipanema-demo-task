import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireBusiness } from '@/lib/business';
import { recurringSessionSchema } from '@/lib/validation';
import { jsonError } from '@/lib/api';
import { syncBusinessSchedule } from '@/lib/schedule';

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { business } = await requireBusiness(request);
    const { id } = await params;
    const input = recurringSessionSchema.parse(await request.json());
    const existing = await prisma.scheduleTemplate.findFirst({
      where: { id, businessId: business.id },
    });
    if (!existing) throw new Error('Серия не найдена');

    const futureSlots = await prisma.scheduleSlot.findMany({
      where: {
        businessId: business.id,
        templateId: id,
        startsAt: { gte: new Date() },
      },
      select: { bookedCount: true },
    });
    const bookedCount = Math.max(0, ...futureSlots.map((slot) => slot.bookedCount));
    const capacity = input.format === 'GROUP' ? input.capacity : 1;
    if (bookedCount > 0) {
      const scheduleChanged =
        input.weekday !== existing.weekday ||
        input.startTime !== existing.startTime ||
        input.startDate !== existing.validFrom.toISOString().slice(0, 10) ||
        input.endDate !== existing.validTo.toISOString().slice(0, 10) ||
        input.format !== existing.format;
      if (scheduleChanged) {
        throw new Error('Для серии с записями можно изменить только примечание и количество мест');
      }
      if (capacity < bookedCount) {
        throw new Error(`Нельзя уменьшить вместимость ниже числа записанных участников (${bookedCount})`);
      }
    }

    const template = await prisma.scheduleTemplate.update({
      where: { id },
      data: {
        weekday: input.weekday,
        startTime: input.startTime,
        endTime: `${String(Number(input.startTime.slice(0, 2)) + 1).padStart(2, '0')}:${input.startTime.slice(3)}`,
        validFrom: new Date(`${input.startDate}T00:00:00.000Z`),
        validTo: new Date(`${input.endDate}T00:00:00.000Z`),
        note: input.note?.trim() || null,
        format: input.format,
        capacity,
      },
    });
    await syncBusinessSchedule(business.id, 120);
    return NextResponse.json({ template });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  try {
    const { business } = await requireBusiness(request);
    const { id } = await params;
    await prisma.scheduleTemplate.deleteMany({ where: { id, businessId: business.id } });
    await syncBusinessSchedule(business.id, 120);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
