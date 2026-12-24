import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from './prisma';

type Db = PrismaClient | Prisma.TransactionClient;

export async function enqueueWebhook(
  db: Db,
  data: {
    eventType: string;
    aggregateType: string;
    aggregateId: string;
    businessId?: string | null;
    payload: Prisma.InputJsonValue;
  },
) {
  return db.webhookEvent.create({
    data: {
      eventType: data.eventType,
      aggregateType: data.aggregateType,
      aggregateId: data.aggregateId,
      businessId: data.businessId ?? null,
      payload: data.payload,
    },
  });
}

export async function dispatchPendingWebhooks(limit = 10) {
  const endpoint = process.env.MOCK_WEBHOOK_URL || 'http://localhost:3000/api/mock-webhook';
  const events = await prisma.webhookEvent.findMany({
    where: {
      status: { in: ['PENDING', 'FAILED'] },
      nextAttemptAt: { lte: new Date() },
    },
    orderBy: { createdAt: 'asc' },
    take: limit,
  });

  const results: Array<{ id: string; ok: boolean; error?: string }> = [];

  for (const event of events) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-webhook-event-id': event.id,
          'x-webhook-event-type': event.eventType,
        },
        body: JSON.stringify({
          id: event.id,
          type: event.eventType,
          aggregateType: event.aggregateType,
          aggregateId: event.aggregateId,
          payload: event.payload,
          createdAt: event.createdAt.toISOString(),
        }),
        cache: 'no-store',
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      await prisma.webhookEvent.update({
        where: { id: event.id },
        data: { status: 'SENT', attempts: { increment: 1 }, lastError: null },
      });
      results.push({ id: event.id, ok: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      const attempts = event.attempts + 1;
      const delayMinutes = Math.min(60, 2 ** Math.min(attempts, 5));
      await prisma.webhookEvent.update({
        where: { id: event.id },
        data: {
          status: 'FAILED',
          attempts,
          lastError: message,
          nextAttemptAt: new Date(Date.now() + delayMinutes * 60_000),
        },
      });
      results.push({ id: event.id, ok: false, error: message });
    }
  }

  return results;
}
