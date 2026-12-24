import { NextRequest, NextResponse } from 'next/server';
import { BookingStatus, Realm } from '@prisma/client';
import { requireAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { jsonError } from '@/lib/api';
import { enqueueWebhook, dispatchPendingWebhooks } from '@/lib/webhook';
import { sendMockSms } from '@/lib/sms';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { account } = await requireAuth(request, Realm.CLIENT);
    const { id } = await params;

    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string; slotId: string; businessId: string; status: BookingStatus }>>`
        SELECT id, "slotId", "businessId", status
        FROM "Booking"
        WHERE id = ${id} AND "clientAccountId" = ${account.id}
        FOR UPDATE
      `;
      const booking = locked[0];
      if (!booking) throw new Error('Запись не найдена');
      if (booking.status !== BookingStatus.CONFIRMED) throw new Error('Запись уже нельзя отменить');

      const updated = await tx.booking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.CANCELLED, cancelledAt: new Date() },
      });
      await tx.scheduleSlot.update({
        where: { id: booking.slotId },
        data: { bookedCount: { decrement: 1 } },
      });

      await enqueueWebhook(tx, {
        eventType: 'booking.cancelled',
        aggregateType: 'Booking',
        aggregateId: booking.id,
        businessId: booking.businessId,
        payload: {
          bookingId: booking.id,
          businessId: booking.businessId,
          slotId: booking.slotId,
          cancelledAt: updated.cancelledAt?.toISOString(),
        },
      });

      return updated;
    });

    await sendMockSms({
      phone: account.phone,
      realm: 'CLIENT',
      accountId: account.id,
      templateType: 'booking_cancelled',
      body: 'Запись отменена. Место снова доступно для бронирования.',
      relatedEntityType: 'Booking',
      relatedEntityId: result.id,
    });
    await dispatchPendingWebhooks();
    return NextResponse.json({ booking: { id: result.id, status: result.status } });
  } catch (error) {
    return jsonError(error);
  }
}
