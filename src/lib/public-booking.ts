import type { NextRequest } from 'next/server';
import { AccountStatus, BookingStatus, Prisma, Realm } from '@prisma/client';
import { getBearerToken, requireAuth } from './auth';
import { prisma } from './prisma';
import { enqueueWebhook } from './webhook';

export async function resolveClientForBooking(
  tx: Prisma.TransactionClient,
  request: NextRequest,
  input?: { firstName?: string; lastName?: string; phone: string },
) {
  const bearer = getBearerToken(request);

  if (bearer) {
    const auth = await requireAuth(request, Realm.CLIENT);
    return { account: auth.account, createdTokens: false };
  }

  if (!input) throw new Error('Укажите данные клиента');

  const existing = await tx.account.findUnique({
    where: { realm_phone: { realm: Realm.CLIENT, phone: input.phone } },
  });

  if (existing?.status === AccountStatus.BLOCKED) {
    throw new Error('Клиентский аккаунт заблокирован');
  }

  if (existing?.status === AccountStatus.DELETED) {
    if (!input.firstName?.trim() || !input.lastName?.trim()) {
      throw new Error('Укажите имя и фамилию для восстановления аккаунта');
    }

    const bookings = await tx.booking.findMany({
      where: { clientAccountId: existing.id },
      select: { slotId: true, status: true },
    });
    const affectedSlotIds = [
      ...new Set(
        bookings
          .filter((booking) => booking.status === BookingStatus.CONFIRMED)
          .map((booking) => booking.slotId),
      ),
    ];

    await tx.booking.deleteMany({ where: { clientAccountId: existing.id } });

    for (const slotId of affectedSlotIds) {
      const bookedCount = await tx.booking.count({
        where: { slotId, status: BookingStatus.CONFIRMED },
      });
      await tx.scheduleSlot.update({
        where: { id: slotId },
        data: { bookedCount },
      });
    }

    await tx.authSession.updateMany({
      where: { accountId: existing.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const account = await tx.account.update({
      where: { id: existing.id },
      data: {
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        status: AccountStatus.ACTIVE,
        deletedAt: null,
        lastLoginAt: new Date(),
        accountVersion: { increment: 1 },
      },
    });

    return { account, createdTokens: true };
  }

  if (existing) {
    const account = await tx.account.update({
      where: { id: existing.id },
      data: { lastLoginAt: new Date() },
    });
    return { account, createdTokens: true };
  }

  if (!input.firstName?.trim() || !input.lastName?.trim()) {
    throw new Error('Укажите имя и фамилию для нового аккаунта');
  }

  const account = await tx.account.create({
    data: {
      realm: Realm.CLIENT,
      phone: input.phone,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      lastLoginAt: new Date(),
    },
  });

  return { account, createdTokens: true };
}

export async function createBookingOutbox(
  tx: Prisma.TransactionClient,
  data: {
    bookingId: string;
    businessId: string;
    slotId: string;
    startsAt: Date;
    firstName: string;
    lastName: string;
    phone: string;
  },
) {
  await enqueueWebhook(tx, {
    eventType: 'booking.created',
    aggregateType: 'Booking',
    aggregateId: data.bookingId,
    businessId: data.businessId,
    payload: {
      bookingId: data.bookingId,
      businessId: data.businessId,
      slotId: data.slotId,
      startsAt: data.startsAt.toISOString(),
      client: {
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone,
      },
    },
  });
}

export async function getBusinessBySlug(slug: string) {
  return prisma.business.findFirst({
    where: { slug, deletedAt: null, isActive: true },
  });
}
