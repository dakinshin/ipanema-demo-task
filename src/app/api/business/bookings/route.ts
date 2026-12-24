import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireBusiness } from '@/lib/business';
import { jsonError } from '@/lib/api';

const weekdays = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
const weekdayShort = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

function dateInTimezone(value: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: timezone,
  }).formatToParts(value);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function weekdayInTimezone(date: string, timezone: string) {
  const value = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: timezone,
  }).format(new Date(`${date}T12:00:00.000Z`));
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(value);
}

function formatLabel(format: 'INDIVIDUAL' | 'GROUP') {
  return format === 'GROUP' ? 'Групповое' : 'Индивидуальное';
}

function shortDate(value: string) {
  return value.slice(5).replace('-', '/');
}

export async function GET(request: NextRequest) {
  try {
    const { business } = await requireBusiness(request);
    const params = request.nextUrl.searchParams;

    const [bookings, templates, sessionGroups] = await Promise.all([
      prisma.booking.findMany({
        where: { businessId: business.id },
        include: { slot: true },
        orderBy: { slot: { startsAt: 'desc' } },
      }),
      prisma.scheduleTemplate.findMany({ where: { businessId: business.id } }),
      prisma.sessionGroup.findMany({ where: { businessId: business.id } }),
    ]);

    const templateMap = new Map(templates.map((template) => [template.id, template]));
    const groupMap = new Map(sessionGroups.map((group) => [group.id, group]));

    const allRows = bookings.map((booking) => {
      const date = dateInTimezone(booking.slot.startsAt, business.timezone);
      const weekday = weekdayInTimezone(date, business.timezone);
      let sessionKey = `slot:${booking.slot.id}`;
      let sessionLabel = booking.slot.note || `${formatLabel(booking.slot.format)} · ${shortDate(date)} · ${weekdays[weekday]}`;

      if (booking.slot.templateId) {
        sessionKey = `template:${booking.slot.templateId}`;
        const template = templateMap.get(booking.slot.templateId);
        if (template) {
          sessionLabel =
            template.note ||
            `${formatLabel(template.format)} · ${weekdays[template.weekday]} · ${template.startTime} · с ${shortDate(template.validFrom.toISOString().slice(0, 10))}`;
        }
      } else if (booking.slot.sessionGroupId) {
        sessionKey = `group:${booking.slot.sessionGroupId}`;
        const group = groupMap.get(booking.slot.sessionGroupId);
        if (group) {
          const entries = Array.isArray(group.entries)
            ? (group.entries as Array<{ date: string; startTime: string }>)
            : [];
          const dates = [...new Set(entries.map((entry) => entry.date))].sort();
          const uniqueWeekdays = [...new Set(dates.map((item) => weekdayInTimezone(item, business.timezone)))];
          const dateLabel =
            dates.length > 0 ? `${shortDate(dates[0])}${dates.length > 1 ? `–${shortDate(dates[dates.length - 1])}` : ''}` : shortDate(date);
          sessionLabel =
            group.note ||
            `${formatLabel(group.format)} · ${dateLabel} · ${uniqueWeekdays.map((day) => weekdayShort[day]).join(', ')}`;
        }
      }

      return {
        id: booking.id,
        firstName: booking.firstName,
        lastName: booking.lastName,
        phone: booking.phone,
        status: booking.status,
        createdAt: booking.createdAt.toISOString(),
        startsAt: booking.slot.startsAt.toISOString(),
        endsAt: booking.slot.endsAt.toISOString(),
        date,
        weekday,
        format: booking.slot.format,
        capacity: booking.slot.capacity,
        bookedCount: booking.slot.bookedCount,
        sessionKey,
        sessionLabel,
      };
    });

    const dateFrom = params.get('dateFrom') || '';
    const dateTo = params.get('dateTo') || '';
    const selectedWeekdays = (params.get('weekdays') || '').split(',').filter(Boolean).map(Number);
    const sessionKey = params.get('sessionKey') || '';
    const client = (params.get('client') || '').trim().toLowerCase();
    const phone = (params.get('phone') || '').replace(/\D/g, '');
    const status = params.get('status') || '';

    const filtered = allRows.filter((row) => {
      if (dateFrom && row.date < dateFrom) return false;
      if (dateTo && row.date > dateTo) return false;
      if (selectedWeekdays.length && !selectedWeekdays.includes(row.weekday)) return false;
      if (sessionKey && row.sessionKey !== sessionKey) return false;
      if (client && !`${row.firstName} ${row.lastName}`.toLowerCase().includes(client)) return false;
      if (phone && !row.phone.replace(/\D/g, '').includes(phone)) return false;
      if (status && row.status !== status) return false;
      return true;
    });

    const pageSize = Math.max(1, Math.min(50, Number(params.get('pageSize')) || 10));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.max(1, Math.min(totalPages, Number(params.get('page')) || 1));
    const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

    const sessionOptions = [...new Map(allRows.map((row) => [row.sessionKey, row.sessionLabel])).entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((left, right) => left.label.localeCompare(right.label, 'ru'));

    return NextResponse.json({
      bookings: paginated,
      total,
      page,
      pageSize,
      totalPages,
      sessionOptions,
    });
  } catch (error) {
    return jsonError(error);
  }
}
