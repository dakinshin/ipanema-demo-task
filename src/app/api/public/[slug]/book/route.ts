import { NextRequest, NextResponse } from 'next/server';
import { Prisma, SlotStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { guestBookingSchema, slotSelectionSchema } from '@/lib/validation';
import { jsonError } from '@/lib/api';
import { resolveClientForBooking, getBusinessBySlug } from '@/lib/public-booking';
import { createSessionTokens, getBearerToken } from '@/lib/auth';
import { dispatchPendingWebhooks } from '@/lib/webhook';
import { sendMockSms } from '@/lib/sms';

type Params = { params: Promise<{ slug: string }> };

type LockedSlot = {
  id: string;
  businessId: string;
  startsAt: Date;
  capacity: number;
  bookedCount: number;
  status: SlotStatus;
};

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { slug } = await params;
    const rawInput = await request.json();
    const slotInput = slotSelectionSchema.parse(rawInput);
    const guestInput = getBearerToken(request) ? null : guestBookingSchema.parse(rawInput);
    const business = await getBusinessBySlug(slug);
    if (!business) throw new Error('Календарь не найден');

    const bookingResult = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<LockedSlot[]>`
        SELECT id, "businessId", "startsAt", capacity, "bookedCount", status
        FROM "ScheduleSlot"
        WHERE id = ${slotInput.slotId} AND "businessId" = ${business.id}
        FOR UPDATE
      `;
      const slot = locked[0];
      if (!slot) throw new Error('Слот не найден');
      if (slot.startsAt.getTime() <= Date.now()) {
        throw new Error('Нельзя записаться на прошедшее занятие');
      }
      if (slot.status !== SlotStatus.AVAILABLE) throw new Error('Слот закрыт');
      if (slot.bookedCount >= slot.capacity) throw new Error('На это время места закончились');

      const client = await resolveClientForBooking(tx, request, guestInput ?? undefined);
      const clientDetails = {
        firstName: client.account.firstName,
        lastName: client.account.lastName,
        phone: client.account.phone,
      };
      const booking = await tx.booking.create({
        data: {
          businessId: business.id,
          slotId: slot.id,
          clientAccountId: client.account.id,
          firstName: clientDetails.firstName,
          lastName: clientDetails.lastName,
          phone: clientDetails.phone,
        },
      });

      await tx.scheduleSlot.update({
        where: { id: slot.id },
        data: { bookedCount: { increment: 1 } },
      });

      await tx.webhookEvent.create({
        data: {
          eventType: 'booking.created',
          aggregateType: 'Booking',
          aggregateId: booking.id,
          businessId: business.id,
          payload: {
            bookingId: booking.id,
            businessId: business.id,
            slotId: slot.id,
            startsAt: slot.startsAt.toISOString(),
            client: clientDetails,
          } satisfies Prisma.InputJsonValue,
        },
      });

      return { booking, client, slot, clientDetails };
    });

    const tokens = bookingResult.client.createdTokens
      ? (await createSessionTokens(bookingResult.client.account.id)).tokens
      : null;

    await sendMockSms({
      phone: bookingResult.clientDetails.phone,
      realm: 'CLIENT',
      accountId: bookingResult.client.account.id,
      templateType: 'booking_confirmed',
      body: `Вы записаны в ${business.name} на ${new Intl.DateTimeFormat('ru-RU', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: business.timezone,
      }).format(bookingResult.slot.startsAt)}.`,
      relatedEntityType: 'Booking',
      relatedEntityId: bookingResult.booking.id,
    });
    await dispatchPendingWebhooks();

    return NextResponse.json(
      {
        booking: {
          id: bookingResult.booking.id,
          startsAt: bookingResult.slot.startsAt.toISOString(),
          businessName: business.name,
        },
        tokens,
        account: tokens
          ? {
              id: bookingResult.client.account.id,
              realm: bookingResult.client.account.realm,
              firstName: bookingResult.client.account.firstName,
              lastName: bookingResult.client.account.lastName,
              phone: bookingResult.client.account.phone,
            }
          : null,
      },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
