import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { BookingFormat } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireBusiness } from '@/lib/business';
import { jsonError } from '@/lib/api';
import { replaceDatedSessionGroup } from '@/lib/schedule';

const schema = z.object({
  entries: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        startTime: z.string().regex(/^\d{2}:\d{2}$/),
      }),
    )
    .min(1),
  note: z.string().trim().max(500).optional(),
  format: z.enum(['INDIVIDUAL', 'GROUP']),
  capacity: z.coerce.number().int().min(1).max(100),
});

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { business } = await requireBusiness(request);
    const { id } = await params;
    const input = schema.parse(await request.json());
    const group = await replaceDatedSessionGroup(
      id,
      business.id,
      input.entries,
      input.format as BookingFormat,
      input.format === 'GROUP' ? input.capacity : 1,
      input.note,
    );
    return NextResponse.json({ sessionGroup: group });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  try {
    const { business } = await requireBusiness(request);
    const { id } = await params;
    const group = await prisma.sessionGroup.findFirst({
      where: { id, businessId: business.id },
      include: { slots: true },
    });
    if (!group) throw new Error('Занятие не найдено');
    if (group.slots.some((slot) => slot.bookedCount > 0)) {
      throw new Error('Нельзя удалить занятие, на которое уже есть записи');
    }
    await prisma.sessionGroup.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
