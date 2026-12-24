import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireBusiness } from '@/lib/business';
import { recurringSessionSchema } from '@/lib/validation';
import { jsonError } from '@/lib/api';
import { createRecurringSession, syncBusinessSchedule } from '@/lib/schedule';

export async function GET(request: NextRequest) {
  try {
    const { business } = await requireBusiness(request);
    const templates = await prisma.scheduleTemplate.findMany({
      where: { businessId: business.id },
      orderBy: [{ validFrom: 'asc' }, { startTime: 'asc' }],
    });
    return NextResponse.json({ templates });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { business } = await requireBusiness(request);
    const input = recurringSessionSchema.parse(await request.json());
    const template = await createRecurringSession(business.id, input);
    await syncBusinessSchedule(business.id, 120);
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
