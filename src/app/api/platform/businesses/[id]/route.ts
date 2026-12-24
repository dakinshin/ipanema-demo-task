import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requirePlatform } from '@/lib/platform';
import { jsonError } from '@/lib/api';
import { recordAudit } from '@/lib/audit';

const schema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  isActive: z.boolean().optional(),
  deleted: z.boolean().optional(),
});

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { account } = await requirePlatform(request);
    const { id } = await params;
    const input = schema.parse(await request.json());
    const before = await prisma.business.findUnique({ where: { id } });
    if (!before) throw new Error('Бизнес не найден');

    const business = await prisma.business.update({
      where: { id },
      data: {
        name: input.name,
        isActive: input.isActive,
        deletedAt: input.deleted ? new Date() : input.deleted === false ? null : undefined,
      },
    });

    const action = input.deleted
      ? 'business.deleted'
      : input.isActive === false
        ? 'business.blocked'
        : input.isActive === true && !before.isActive
          ? 'business.restored'
          : 'business.updated';

    await recordAudit(prisma, {
      actorAccountId: account.id,
      action,
      entityType: 'Business',
      entityId: business.id,
      before: { name: before.name, isActive: before.isActive, deletedAt: before.deletedAt?.toISOString() },
      after: { name: business.name, isActive: business.isActive, deletedAt: business.deletedAt?.toISOString() },
      request,
    });

    return NextResponse.json({ business });
  } catch (error) {
    return jsonError(error);
  }
}
