import { NextRequest, NextResponse } from 'next/server';
import { AccountStatus, Realm } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { clientIdentifySchema } from '@/lib/validation';
import { createSessionTokens } from '@/lib/auth';
import { jsonError } from '@/lib/api';

export async function POST(request: NextRequest) {
  try {
    const input = clientIdentifySchema.parse(await request.json());
    const account = await prisma.account.findUnique({
      where: { realm_phone: { realm: Realm.CLIENT, phone: input.phone } },
    });

    if (!account) {
      return NextResponse.json({
        exists: false,
        phone: input.phone,
      });
    }

    if (account.status === AccountStatus.DELETED) {
      return NextResponse.json({
        exists: false,
        deleted: true,
        phone: input.phone,
      });
    }

    if (account.status !== AccountStatus.ACTIVE) {
      throw new Error('Клиентский аккаунт заблокирован');
    }

    await prisma.account.update({
      where: { id: account.id },
      data: { lastLoginAt: new Date() },
    });
    const result = await createSessionTokens(account.id);

    return NextResponse.json({
      exists: true,
      account: {
        id: account.id,
        realm: account.realm,
        firstName: account.firstName,
        lastName: account.lastName,
        phone: account.phone,
      },
      tokens: result.tokens,
    });
  } catch (error) {
    return jsonError(error);
  }
}
