import { NextRequest, NextResponse } from 'next/server';
import { BookingStatus } from '@prisma/client';
import { requireBusiness } from '@/lib/business';
import { prisma } from '@/lib/prisma';
import { jsonError } from '@/lib/api';
import { enqueueWebhook, dispatchPendingWebhooks } from '@/lib/webhook';
import { sendMockSms } from '@/lib/sms';
import { recordAudit } from '@/lib/audit';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { account, business } = await requireBusiness(request);
    const { id } = await params;

    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{
        id: string;
        slotId: string;
        status: BookingStatus;
        phone: string;
        clientAccountId: string;
      }>>`
        SELECT id, "slotId", status, phone, "clientAccountId"
        FROM "Booking"
        WHERE id = ${id} AND "businessId" = ${business.id}
        FOR UPDATE
      `;
      const booking = locked[0];
      if (!booking) throw new Error('Запись не найдена');
      if (booking.status !== BookingStatus.CONFIRMED) throw new Error('Запись уже нельзя отменить');

      const updated = await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: 'Отменено администратором бизнеса',
        },
      });
      await tx.scheduleSlot.update({
        where: { id: booking.slotId },
        data: { bookedCount: { decrement: 1 } },
      });
      await enqueueWebhook(tx, {
        eventType: 'booking.cancelled',
        aggregateType: 'Booking',
        aggregateId: booking.id,
        businessId: business.id,
        payload: {
          bookingId: booking.id,
          businessId: business.id,
          slotId: booking.slotId,
          cancelledAt: updated.cancelledAt?.toISOString(),
          cancelledBy: 'business',
        },
      });
      return { updated, booking };
    });

    await recordAudit(prisma, {
      actorAccountId: account.id,
      action: 'booking.cancelled_by_business',
      entityType: 'Booking',
      entityId: result.updated.id,
      after: { status: result.updated.status },
      request,
    });
    await sendMockSms({
      phone: result.booking.phone,
      realm: 'CLIENT',
      accountId: result.booking.clientAccountId,
      templateType: 'booking_cancelled',
      body: 'Запись отменена администратором бизнеса.',
      relatedEntityType: 'Booking',
      relatedEntityId: result.updated.id,
    });
    await dispatchPendingWebhooks();

    return NextResponse.json({ booking: { id: result.updated.id, status: result.updated.status } });
  } catch (error) {
    return jsonError(error);
  }
}
