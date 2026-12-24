import type { Prisma, PrismaClient } from '@prisma/client';
import type { NextRequest } from 'next/server';

type Db = PrismaClient | Prisma.TransactionClient;

export async function recordAudit(
  db: Db,
  data: {
    actorAccountId?: string | null;
    action: string;
    entityType: string;
    entityId: string;
    before?: Prisma.InputJsonValue;
    after?: Prisma.InputJsonValue;
    request?: NextRequest;
  },
) {
  await db.auditLog.create({
    data: {
      actorAccountId: data.actorAccountId ?? null,
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId,
      before: data.before,
      after: data.after,
      ipAddress:
        data.request?.headers.get('x-forwarded-for') ??
        data.request?.headers.get('x-real-ip') ??
        null,
      userAgent: data.request?.headers.get('user-agent') ?? null,
    },
  });
}
