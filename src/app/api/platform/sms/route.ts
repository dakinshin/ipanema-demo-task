import { NextRequest, NextResponse } from 'next/server';
import { SmsStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requirePlatform } from '@/lib/platform';
import { jsonError } from '@/lib/api';

export async function GET(request: NextRequest) {
  try {
    await requirePlatform(request);
    const search = request.nextUrl.searchParams.get('search')?.trim();
    const status = request.nextUrl.searchParams.get('status');
    const messages = await prisma.smsMessage.findMany({
      where: {
        ...(search ? { recipientPhone: { contains: search } } : {}),
        ...(status && Object.values(SmsStatus).includes(status as SmsStatus) ? { status: status as SmsStatus } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    return NextResponse.json({ messages });
  } catch (error) {
    return jsonError(error);
  }
}
