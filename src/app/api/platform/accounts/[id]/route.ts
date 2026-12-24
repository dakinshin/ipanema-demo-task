import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requirePlatform } from '@/lib/platform';
import { jsonError } from '@/lib/api';
import { recordAudit } from '@/lib/audit';
import { normalizePhone } from '@/lib/phone';

const schema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  phone: z.string().trim().min(10).transform(normalizePhone).optional(),
  status: z.enum(['ACTIVE', 'BLOCKED', 'DELETED']).optional(),
  revokeSessions: z.boolean().optional(),
});

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { account: actor } = await requirePlatform(request);
    const { id } = await params;
    const input = schema.parse(await request.json());
    if (actor.id === id && input.status && input.status !== 'ACTIVE') {
      throw new Error('Нельзя заблокировать или удалить собственный платформенный аккаунт');
    }

    const before = await prisma.account.findUnique({ where: { id } });
    if (!before) throw new Error('Аккаунт не найден');

    const shouldRevoke = input.revokeSessions || input.status === 'BLOCKED' || input.status === 'DELETED';
    const account = await prisma.account.update({
      where: { id },
      data: {
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone,
        status: input.status,
        deletedAt: input.status === 'DELETED' ? new Date() : input.status === 'ACTIVE' ? null : undefined,
        accountVersion: shouldRevoke ? { increment: 1 } : undefined,
      },
    });

    if (shouldRevoke) {
      await prisma.authSession.updateMany({
        where: { accountId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    const action = input.revokeSessions
      ? 'account.sessions_revoked'
      : input.status === 'DELETED'
        ? 'account.deleted'
        : input.status === 'BLOCKED'
          ? 'account.blocked'
          : input.status === 'ACTIVE' && before.status !== 'ACTIVE'
            ? 'account.restored'
            : 'account.updated';

    await recordAudit(prisma, {
      actorAccountId: actor.id,
      action,
      entityType: 'Account',
      entityId: account.id,
      before: {
        firstName: before.firstName,
        lastName: before.lastName,
        phone: before.phone,
        status: before.status,
      },
      after: {
        firstName: account.firstName,
        lastName: account.lastName,
        phone: account.phone,
        status: account.status,
      },
      request,
    });

    return NextResponse.json({
      account: {
        id: account.id,
        realm: account.realm,
        firstName: account.firstName,
        lastName: account.lastName,
        phone: account.phone,
        status: account.status,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
