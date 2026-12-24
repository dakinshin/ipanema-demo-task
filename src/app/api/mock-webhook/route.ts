import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { jsonError } from '@/lib/api';

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    await prisma.mockWebhookDelivery.create({
      data: {
        eventId: request.headers.get('x-webhook-event-id') || payload.id,
        eventType: request.headers.get('x-webhook-event-type') || payload.type,
        payload,
      },
    });
    return NextResponse.json({ received: true });
  } catch (error) {
    return jsonError(error);
  }
}

export async function GET() {
  const deliveries = await prisma.mockWebhookDelivery.findMany({
    orderBy: { receivedAt: 'desc' },
    take: 20,
  });
  return NextResponse.json({ deliveries });
}
