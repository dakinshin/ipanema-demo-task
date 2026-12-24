import { NextRequest, NextResponse } from 'next/server';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { BookingFormat } from '@prisma/client';
import { requireBusiness } from '@/lib/business';
import { jsonError } from '@/lib/api';
import { sessionSchema } from '@/lib/validation';
import {
  createDatedSessionGroup,
  createRecurringSession,
  syncBusinessSchedule,
} from '@/lib/schedule';

dayjs.extend(utc);
dayjs.extend(timezone);

export async function POST(request: NextRequest) {
  try {
    const { business } = await requireBusiness(request);
    const input = sessionSchema.parse(await request.json());
    const capacity = input.format === BookingFormat.GROUP ? input.capacity : 1;
    const today = dayjs().tz(business.timezone).format('YYYY-MM-DD');
    const dates =
      input.mode === 'RECURRING'
        ? [input.startDate, input.endDate]
        : input.mode === 'SINGLE'
          ? [input.date]
          : input.entries.map((entry) => entry.date);
    if (dates.some((date) => date < today)) {
      throw new Error('Нельзя создавать занятия в прошлом');
    }

    if (input.mode === 'RECURRING') {
      const template = await createRecurringSession(business.id, {
        weekday: input.weekday,
        startDate: input.startDate,
        endDate: input.endDate,
        startTime: input.startTime,
        note: input.note,
        format: input.format,
        capacity,
      });
      await syncBusinessSchedule(business.id, 120);
      return NextResponse.json({ mode: input.mode, template }, { status: 201 });
    }

    if (input.mode === 'SINGLE') {
      const group = await createDatedSessionGroup(
        business.id,
        [{ date: input.date, startTime: input.startTime }],
        input.format,
        capacity,
        input.note,
      );
      return NextResponse.json({ mode: input.mode, sessionGroup: group }, { status: 201 });
    }

    const group = await createDatedSessionGroup(business.id, input.entries, input.format, capacity, input.note);
    return NextResponse.json(
      { mode: input.mode, sessionGroup: group, count: input.entries.length },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
