import { NextRequest, NextResponse } from 'next/server';
import { Realm } from '@prisma/client';
import { requireAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { jsonError } from '@/lib/api';

export async function GET(request: NextRequest) {
  try {
    const { account } = await requireAuth(request, Realm.CLIENT);
    const bookings = await prisma.booking.findMany({
      where: { clientAccountId: account.id },
      include: { business: true, slot: true },
      orderBy: { slot: { startsAt: 'desc' } },
    });

    return NextResponse.json({
      bookings: bookings.map((booking) => ({
        id: booking.id,
        status: booking.status,
        businessName: booking.business.name,
        businessSlug: booking.business.slug,
        businessAddress: booking.business.address,
        startsAt: booking.slot.startsAt.toISOString(),
        endsAt: booking.slot.endsAt.toISOString(),
        format: booking.slot.format,
        note: booking.slot.note,
      })),
    });
  } catch (error) {
    return jsonError(error);
  }
}
