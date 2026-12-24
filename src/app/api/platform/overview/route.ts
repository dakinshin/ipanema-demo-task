import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requirePlatform } from '@/lib/platform';
import { jsonError } from '@/lib/api';

export async function GET(request: NextRequest) {
  try {
    await requirePlatform(request);
    const [
      businesses,
      activeBusinesses,
      accounts,
      clientAccounts,
      businessAccounts,
      bookings,
      cancelled,
      smsMessages,
      recentAudit,
      recentSms,
    ] = await Promise.all([
      prisma.business.count(),
      prisma.business.count({ where: { isActive: true, deletedAt: null } }),
      prisma.account.count(),
      prisma.account.count({ where: { realm: 'CLIENT' } }),
      prisma.account.count({ where: { realm: 'BUSINESS' } }),
      prisma.booking.count(),
      prisma.booking.count({ where: { status: 'CANCELLED' } }),
      prisma.smsMessage.count(),
      prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8 }),
      prisma.smsMessage.findMany({ orderBy: { createdAt: 'desc' }, take: 8 }),
    ]);

    return NextResponse.json({
      stats: {
        businesses,
        activeBusinesses,
        accounts,
        clientAccounts,
        businessAccounts,
        bookings,
        cancelled,
        smsMessages,
      },
      recentAudit,
      recentSms,
    });
  } catch (error) {
    return jsonError(error);
  }
}
