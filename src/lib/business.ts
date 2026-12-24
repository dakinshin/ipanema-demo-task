import type { NextRequest } from 'next/server';
import { AccountStatus, Realm } from '@prisma/client';
import { requireAuth } from './auth';
import { prisma } from './prisma';

export async function requireBusiness(request: NextRequest) {
  const auth = await requireAuth(request, Realm.BUSINESS);
  if (auth.account.status !== AccountStatus.ACTIVE) throw new Error('Аккаунт заблокирован');

  const membership = await prisma.businessMember.findFirst({
    where: { accountId: auth.account.id },
    include: { business: true },
    orderBy: { createdAt: 'asc' },
  });

  if (!membership) throw new Error('Бизнес не найден');
  if (membership.business.deletedAt || !membership.business.isActive) {
    throw new Error('Бизнес заблокирован');
  }

  return { ...auth, membership, business: membership.business };
}
