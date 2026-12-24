import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requirePlatform } from '@/lib/platform';
import { jsonError } from '@/lib/api';

export async function GET(request: NextRequest) {
  try {
    await requirePlatform(request);
    const logs = await prisma.auditLog.findMany({
      include: { actor: { select: { firstName: true, lastName: true, phone: true, realm: true } } },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    return NextResponse.json({ logs });
  } catch (error) {
    return jsonError(error);
  }
}
