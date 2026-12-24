import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyToken } from '@/lib/jwt';
import { prisma } from '@/lib/prisma';
import { jsonError } from '@/lib/api';

const schema = z.object({ refreshToken: z.string().optional() });

export async function POST(request: NextRequest) {
  try {
    const { refreshToken } = schema.parse(await request.json().catch(() => ({})));
    if (refreshToken) {
      const payload = await verifyToken(refreshToken, 'refresh').catch(() => null);
      if (payload) {
        await prisma.authSession.updateMany({
          where: { id: payload.sessionId, accountId: payload.sub! },
          data: { revokedAt: new Date() },
        });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
