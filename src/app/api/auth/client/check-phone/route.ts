import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Realm } from '@prisma/client';
import { phoneSchema } from '@/lib/validation';
import { prisma } from '@/lib/prisma';
import { jsonError } from '@/lib/api';

const schema = z.object({ phone: phoneSchema });

export async function POST(request: NextRequest) {
  try {
    const { phone } = schema.parse(await request.json());
    const account = await prisma.account.findUnique({
      where: { realm_phone: { realm: Realm.CLIENT, phone } },
      select: { id: true, status: true },
    });

    return NextResponse.json({
      exists: Boolean(account && account.status !== 'DELETED'),
    });
  } catch (error) {
    return jsonError(error);
  }
}
