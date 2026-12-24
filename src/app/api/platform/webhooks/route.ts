import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requirePlatform } from '@/lib/platform';
import { jsonError } from '@/lib/api';

export async function GET(request: NextRequest) {
  try {
    await requirePlatform(request);

    const [events, deliveries] = await Promise.all([
      prisma.webhookEvent.findMany({
        include: { business: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.mockWebhookDelivery.findMany({
        orderBy: { receivedAt: 'desc' },
        take: 100,
      }),
    ]);

    return NextResponse.json({
      events: events.map((event) => ({
        id: event.id,
        eventType: event.eventType,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        status: event.status,
        attempts: event.attempts,
        nextAttemptAt: event.nextAttemptAt.toISOString(),
        lastError: event.lastError,
        payload: event.payload,
        createdAt: event.createdAt.toISOString(),
        updatedAt: event.updatedAt.toISOString(),
        business: event.business,
      })),
      deliveries: deliveries.map((delivery) => ({
        id: delivery.id,
        eventId: delivery.eventId,
        eventType: delivery.eventType,
        payload: delivery.payload,
        receivedAt: delivery.receivedAt.toISOString(),
      })),
    });
  } catch (error) {
    return jsonError(error);
  }
}
