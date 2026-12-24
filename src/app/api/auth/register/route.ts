import { NextRequest, NextResponse } from 'next/server';
import { AccountStatus, BookingStatus, Realm } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { registerSchema } from '@/lib/validation';
import { createSessionTokens } from '@/lib/auth';
import { jsonError } from '@/lib/api';
import { makeSlugCandidate } from '@/lib/slug';
import { sendMockSms } from '@/lib/sms';
import { recordAudit } from '@/lib/audit';

export async function POST(request: NextRequest) {
  try {
    const input = registerSchema.parse(await request.json());
    if (input.realm === Realm.PLATFORM) {
      throw new Error('Платформенный аккаунт создаётся только администратором платформы');
    }

    const existing = await prisma.account.findUnique({
      where: { realm_phone: { realm: input.realm, phone: input.phone } },
    });

    let account;
    let restored = false;

    if (existing) {
      if (existing.status === AccountStatus.BLOCKED) {
        throw new Error('Аккаунт заблокирован');
      }

      if (existing.status !== AccountStatus.DELETED) {
        throw new Error('Аккаунт с таким телефоном уже зарегистрирован в этом разделе');
      }

      account = await prisma.$transaction(async (tx) => {
        const bookings = await tx.booking.findMany({
          where: { clientAccountId: existing.id },
          select: { slotId: true, status: true },
        });
        const affectedSlotIds = [
          ...new Set(
            bookings
              .filter((booking) => booking.status === BookingStatus.CONFIRMED)
              .map((booking) => booking.slotId),
          ),
        ];

        await tx.booking.deleteMany({ where: { clientAccountId: existing.id } });

        for (const slotId of affectedSlotIds) {
          const bookedCount = await tx.booking.count({
            where: { slotId, status: BookingStatus.CONFIRMED },
          });
          await tx.scheduleSlot.update({
            where: { id: slotId },
            data: { bookedCount },
          });
        }

        await tx.authSession.updateMany({
          where: { accountId: existing.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });

        return tx.account.update({
          where: { id: existing.id },
          data: {
            firstName: input.firstName,
            lastName: input.lastName,
            status: AccountStatus.ACTIVE,
            deletedAt: null,
            lastLoginAt: new Date(),
            accountVersion: { increment: 1 },
          },
        });
      });
      restored = true;

      await recordAudit(prisma, {
        actorAccountId: account.id,
        action: 'account.restored_after_registration',
        entityType: 'Account',
        entityId: account.id,
        before: {
          firstName: existing.firstName,
          lastName: existing.lastName,
          status: existing.status,
          deletedAt: existing.deletedAt?.toISOString(),
        },
        after: {
          firstName: account.firstName,
          lastName: account.lastName,
          status: account.status,
          deletedAt: null,
        },
        request,
      });
    } else {
      account = await prisma.account.create({
        data: {
          realm: input.realm,
          phone: input.phone,
          firstName: input.firstName,
          lastName: input.lastName,
          status: AccountStatus.ACTIVE,
          lastLoginAt: new Date(),
        },
      });
    }

    if (input.realm === Realm.BUSINESS && !restored) {
      const businessName = input.businessName?.trim() || `Бизнес ${input.firstName}`;
      let slug = makeSlugCandidate(businessName);
      while (await prisma.business.findUnique({ where: { slug } })) {
        slug = makeSlugCandidate(businessName);
      }

      const business = await prisma.business.create({
        data: {
          name: businessName,
          slug,
          timezone: 'Europe/Moscow',
          members: {
            create: { accountId: account.id, role: 'OWNER' },
          },
        },
      });

      await recordAudit(prisma, {
        actorAccountId: account.id,
        action: 'business.registered',
        entityType: 'Business',
        entityId: business.id,
        after: { name: business.name, slug: business.slug },
        request,
      });
    }

    await sendMockSms({
      phone: account.phone,
      realm: account.realm,
      accountId: account.id,
      templateType: 'registration_confirmed',
      body: `Регистрация в разделе ${account.realm} подтверждена.`,
    });

    const result = await createSessionTokens(account.id);
    return NextResponse.json({
      account: {
        id: result.account.id,
        realm: result.account.realm,
        firstName: result.account.firstName,
        lastName: result.account.lastName,
        phone: result.account.phone,
      },
      tokens: result.tokens,
    });
  } catch (error) {
    return jsonError(error);
  }
}
