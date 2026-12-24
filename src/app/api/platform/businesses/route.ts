import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requirePlatform } from '@/lib/platform';
import { jsonError } from '@/lib/api';

export async function GET(request: NextRequest) {
  try {
    await requirePlatform(request);
    const search = request.nextUrl.searchParams.get('search')?.trim();
    const businesses = await prisma.business.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { slug: { contains: search, mode: 'insensitive' } },
              { members: { some: { account: { phone: { contains: search } } } } },
            ],
          }
        : undefined,
      include: {
        members: { include: { account: true } },
        _count: { select: { bookings: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      businesses: businesses.map((business) => ({
        id: business.id,
        name: business.name,
        slug: business.slug,
        publicUrl: `${process.env.APP_URL || 'http://localhost:3000'}/b/${business.slug}`,
        isActive: business.isActive,
        deletedAt: business.deletedAt,
        createdAt: business.createdAt,
        bookingsCount: business._count.bookings,
        owner: business.members[0]
          ? {
              id: business.members[0].account.id,
              firstName: business.members[0].account.firstName,
              lastName: business.members[0].account.lastName,
              phone: business.members[0].account.phone,
              status: business.members[0].account.status,
            }
          : null,
      })),
    });
  } catch (error) {
    return jsonError(error);
  }
}
