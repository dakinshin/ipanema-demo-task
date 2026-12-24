import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { jsonError } from '@/lib/api';

export async function GET(request: NextRequest) {
  try {
    const { account } = await requireAuth(request);
    const membership =
      account.realm === 'BUSINESS'
        ? await prisma.businessMember.findFirst({
            where: { accountId: account.id },
            include: { business: { select: { name: true } } },
            orderBy: { createdAt: 'asc' },
          })
        : null;

    return NextResponse.json({
      account: {
        id: account.id,
        realm: account.realm,
        firstName: account.firstName,
        lastName: account.lastName,
        phone: account.phone,
        status: account.status,
        businessName: membership?.business.name ?? null,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
