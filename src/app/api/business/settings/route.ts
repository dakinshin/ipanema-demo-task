import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireBusiness } from '@/lib/business';
import { jsonError } from '@/lib/api';
import { recordAudit } from '@/lib/audit';
import { syncBusinessSchedule } from '@/lib/schedule';

const settingsSchema = z.object({
  businessName: z.string().trim().min(1, 'Укажите название бизнеса').max(120),
  address: z.string().trim().max(300).optional(),
  firstName: z.string().trim().min(1, 'Укажите имя').max(80),
  lastName: z.string().trim().min(1, 'Укажите фамилию').max(80),
  timezone: z.string().trim().min(1),
});

export async function GET(request: NextRequest) {
  try {
    const { account, business } = await requireBusiness(request);
    return NextResponse.json({
      account: {
        firstName: account.firstName,
        lastName: account.lastName,
        phone: account.phone,
      },
      business: {
        id: business.id,
        name: business.name,
        address: business.address,
        timezone: business.timezone,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { account, business } = await requireBusiness(request);
    const input = settingsSchema.parse(await request.json());

    try {
      new Intl.DateTimeFormat('en-US', { timeZone: input.timezone }).format(new Date());
    } catch {
      throw new Error('Указана неверная таймзона');
    }

    const [updatedBusiness, updatedAccount] = await prisma.$transaction([
      prisma.business.update({
        where: { id: business.id },
        data: { name: input.businessName, address: input.address?.trim() || null, timezone: input.timezone },
      }),
      prisma.account.update({
        where: { id: account.id },
        data: { firstName: input.firstName, lastName: input.lastName },
      }),
    ]);

    await syncBusinessSchedule(business.id, 120);
    await recordAudit(prisma, {
      actorAccountId: account.id,
      action: 'business.settings_updated',
      entityType: 'Business',
      entityId: business.id,
      before: {
        name: business.name,
        address: business.address,
        timezone: business.timezone,
        firstName: account.firstName,
        lastName: account.lastName,
      },
      after: {
        name: updatedBusiness.name,
        address: updatedBusiness.address,
        timezone: updatedBusiness.timezone,
        firstName: updatedAccount.firstName,
        lastName: updatedAccount.lastName,
      },
      request,
    });

    return NextResponse.json({
      account: {
        firstName: updatedAccount.firstName,
        lastName: updatedAccount.lastName,
        phone: updatedAccount.phone,
      },
      business: {
        id: updatedBusiness.id,
        name: updatedBusiness.name,
        address: updatedBusiness.address,
        timezone: updatedBusiness.timezone,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
