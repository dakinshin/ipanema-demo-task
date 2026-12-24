import { NextRequest, NextResponse } from 'next/server';
import { AccountStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { loginSchema } from '@/lib/validation';
import { createSessionTokens } from '@/lib/auth';
import { jsonError } from '@/lib/api';
import { sendMockSms } from '@/lib/sms';

export async function POST(request: NextRequest) {
  try {
    const input = loginSchema.parse(await request.json());
    const account = await prisma.account.findUnique({
      where: { realm_phone: { realm: input.realm, phone: input.phone } },
    });

    if (!account) throw new Error('Аккаунт не найден. Сначала зарегистрируйтесь');
    if (account.status === AccountStatus.DELETED) {
      throw new Error('Аккаунт удалён. Зарегистрируйтесь заново');
    }
    if (account.status !== AccountStatus.ACTIVE) throw new Error('Аккаунт заблокирован');

    const updated = await prisma.account.update({
      where: { id: account.id },
      data: { lastLoginAt: new Date() },
    });
    const result = await createSessionTokens(updated.id);
    await sendMockSms({
      phone: updated.phone,
      realm: updated.realm,
      accountId: updated.id,
      templateType: 'login_confirmed',
      body: `Вход в раздел ${updated.realm} подтверждён.`,
    });

    return NextResponse.json({
      account: {
        id: updated.id,
        realm: updated.realm,
        firstName: updated.firstName,
        lastName: updated.lastName,
        phone: updated.phone,
      },
      tokens: result.tokens,
    });
  } catch (error) {
    return jsonError(error);
  }
}
