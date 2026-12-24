import type { Realm } from '@prisma/client';
import { prisma } from './prisma';

export async function sendMockSms(data: {
  phone: string;
  realm?: Realm;
  accountId?: string | null;
  templateType: string;
  body: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
}) {
  return prisma.smsMessage.create({
    data: {
      recipientPhone: data.phone,
      realm: data.realm,
      accountId: data.accountId ?? null,
      templateType: data.templateType,
      body: data.body,
      provider: 'mock',
      providerMessageId: `mock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      status: 'DELIVERED',
      sentAt: new Date(),
      deliveredAt: new Date(),
      relatedEntityType: data.relatedEntityType,
      relatedEntityId: data.relatedEntityId,
    },
  });
}
