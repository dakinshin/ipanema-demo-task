import { NextRequest, NextResponse } from 'next/server';
import { Realm } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requirePlatform } from '@/lib/platform';
import { jsonError } from '@/lib/api';

export async function GET(request: NextRequest) {
  try {
    await requirePlatform(request);
    const search = request.nextUrl.searchParams.get('search')?.trim();
    const realm = request.nextUrl.searchParams.get('realm');
    const where = {
      ...(Object.values(Realm).includes(realm as Realm) ? { realm: realm as Realm } : {}),
      ...(search
        ? {
            OR: [
              { phone: { contains: search } },
              { firstName: { contains: search, mode: 'insensitive' as const } },
              { lastName: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const accounts = await prisma.account.findMany({
      where,
      include: {
        memberships: { include: { business: true } },
        _count: { select: { bookings: true, sessions: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });

    return NextResponse.json({
      accounts: accounts.map((account) => ({
        id: account.id,
        realm: account.realm,
        firstName: account.firstName,
        lastName: account.lastName,
        phone: account.phone,
        status: account.status,
        createdAt: account.createdAt,
        lastLoginAt: account.lastLoginAt,
        bookingsCount: account._count.bookings,
        sessionsCount: account._count.sessions,
        businesses: account.memberships.map((membership) => ({
          id: membership.business.id,
          name: membership.business.name,
          slug: membership.business.slug,
          active: membership.business.isActive,
        })),
      })),
    });
  } catch (error) {
    return jsonError(error);
  }
}
