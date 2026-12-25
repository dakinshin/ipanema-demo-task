'use client';

import { useEffect, useState } from 'react';
import {
  Alert,
  Anchor,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Tabs,
  Text,
  Title,
  useMantineTheme,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconCalendar, IconMapPin } from '@tabler/icons-react';
import tippy from 'tippy.js';
import 'tippy.js/dist/tippy.css';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import ruLocale from '@fullcalendar/core/locales/ru';
import { PageHeading, RealmShell } from '@/components/realm-shell';
import { realmFetch } from '@/lib/client-api';
import { formatDate, formatDateTime, formatTime } from '@/lib/format';
import { bookingStatusColors, bookingStatusLabel } from '@/lib/booking-status';
import { downloadBookingIcs } from '@/lib/ical';

function escapeTooltipHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function clientEventTooltipHtml(data: {
  businessName: string;
  address: string | null;
  date: string;
  time: string;
  color: string;
}) {
  return `
    <div style="display:flex;align-items:center;gap:8px;font-weight:700;">
      <span style="display:inline-block;width:11px;height:11px;border-radius:999px;background:${data.color};border:1px solid rgba(255,255,255,.55);"></span>
      <span>${escapeTooltipHtml(data.businessName)}</span>
    </div>
    ${data.address ? `<div style="margin-top:5px;color:#e9ecef;">${escapeTooltipHtml(data.address)}</div>` : ''}
    <div style="margin-top:5px;color:#e9ecef;">${escapeTooltipHtml(data.date)}</div>
    <div style="margin-top:2px;color:#dee2e6;">${escapeTooltipHtml(data.time)}</div>
  `;
}

type Booking = {
  id: string;
  status: string;
  businessName: string;
  businessSlug: string;
  businessAddress: string | null;
  startsAt: string;
  endsAt: string;
  format: 'INDIVIDUAL' | 'GROUP';
  note: string | null;
};

export default function ClientBookingsPage() {
  const theme = useMantineTheme();
  const primaryColor = theme.primaryColor;
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [tab, setTab] = useState<'active' | 'archive'>('active');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [now, setNow] = useState<number | null>(null);

  const load = async () => {
    try {
      const data = await realmFetch<{ bookings: Booking[] }>('CLIENT', '/api/client/bookings');
      setBookings(data.bookings);
    } catch (error) {
      notifications.show({ title: 'Ошибка', message: String(error), color: 'red' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setNow(Date.now());
    void load();
  }, []);

  const cancel = async (id: string) => {
    if (!window.confirm('Отменить запись? Место сразу станет доступно другим клиентам.')) return;
    setCancelling(id);
    try {
      await realmFetch('CLIENT', `/api/client/bookings/${id}/cancel`, { method: 'POST' });
      notifications.show({ title: 'Запись отменена', message: 'Место освобождено', color: 'teal' });
      await load();
    } catch (error) {
      notifications.show({ title: 'Ошибка отмены', message: String(error), color: 'red' });
    } finally {
      setCancelling(null);
    }
  };

  const currentTime = now ?? Number.POSITIVE_INFINITY;
  const activeBookings = bookings
    .filter((booking) => new Date(booking.startsAt).getTime() >= currentTime)
    .sort((left, right) => new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime());
  const archivedBookings = bookings
    .filter((booking) => new Date(booking.startsAt).getTime() < currentTime)
    .sort((left, right) => new Date(right.startsAt).getTime() - new Date(left.startsAt).getTime());
  const visibleBookings = tab === 'active' ? activeBookings : archivedBookings;
  const businessesBySlug = new Map<
    string,
    { businessName: string; businessSlug: string; lastStartsAt: string }
  >();
  for (const booking of bookings) {
    if (!businessesBySlug.has(booking.businessSlug)) {
      businessesBySlug.set(booking.businessSlug, {
        businessName: booking.businessName,
        businessSlug: booking.businessSlug,
        lastStartsAt: booking.startsAt,
      });
    }
  }
  const businessNavItems = [...businessesBySlug.values()]
    .sort((left, right) => right.lastStartsAt.localeCompare(left.lastStartsAt))
    .map((business) => ({
      href: `/b/${business.businessSlug}`,
      label: `Больше от ${business.businessName}`,
      color: 'teal',
      variant: 'light' as const,
    }));

  return (
    <RealmShell
      realm="CLIENT"
      title="Кабинет клиента"
      navItems={[{ href: '/client/bookings', label: 'Мои записи' }, ...businessNavItems]}
    >
      <PageHeading
        title="Мои записи"
        description="Активные записи и архив посещений."
        action={
          <Group gap="sm" align="center" wrap="wrap" justify="flex-end">
            <SegmentedControl
              value={viewMode}
              onChange={(value) => setViewMode((value as 'list' | 'calendar') ?? 'list')}
              data={[
                { value: 'list', label: 'Список' },
                { value: 'calendar', label: 'Календарь' },
              ]}
              radius="xl"
              size="sm"
            />
            <Tabs value={tab} onChange={(value) => setTab((value as 'active' | 'archive') ?? 'active')} variant="pills" radius="xl">
              <Tabs.List>
                <Tabs.Tab value="active">
                  <Group gap={6} wrap="nowrap">
                    Активные записи
                    <Badge size="xs" variant="light">{activeBookings.length}</Badge>
                  </Group>
                </Tabs.Tab>
                <Tabs.Tab value="archive">
                  <Group gap={6} wrap="nowrap">
                    Архив
                    <Badge size="xs" variant="light" color="gray">{archivedBookings.length}</Badge>
                  </Group>
                </Tabs.Tab>
              </Tabs.List>
            </Tabs>
          </Group>
        }
      />
      {loading ? (
        <Group justify="center" py="xl"><Loader /></Group>
      ) : visibleBookings.length === 0 ? (
        <Alert color="blue" title={tab === 'active' ? 'Активных записей нет' : 'Архив пуст'}>
          {tab === 'active'
            ? 'Откройте публичную ссылку бизнеса и выберите свободное время.'
            : 'Прошедшие записи будут появляться здесь.'}
        </Alert>
      ) : viewMode === 'calendar' ? (
        <Card radius="lg" padding="md">
          <div className="client-bookings-calendar">
          <FullCalendar
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            locale={ruLocale}
            firstDay={1}
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'dayGridMonth,timeGridWeek,timeGridDay',
            }}
            buttonText={{ today: 'Сегодня', month: 'Месяц', week: 'Неделя', day: 'День' }}
            height="auto"
            contentHeight={680}
            allDaySlot={false}
            slotMinTime="08:00:00"
            slotMaxTime="22:00:00"
            nowIndicator
            events={visibleBookings.map((booking) => {
              const eventColor =
                tab === 'archive'
                  ? '#ced4da'
                  : booking.status === 'CANCELLED'
                    ? '#ffc9c9'
                    : '#74c0fc';
              return {
                id: booking.id,
                title: `${formatTime(booking.startsAt)}–${formatTime(booking.endsAt)} · ${
                  booking.note ? `${booking.businessName} · ${booking.note}` : booking.businessName
                }`,
                start: booking.startsAt,
                end: booking.endsAt,
                backgroundColor: 'transparent',
                borderColor: 'transparent',
                textColor: '#212529',
                extendedProps: {
                  eventColor,
                  businessName: booking.businessName,
                  businessAddress: booking.businessAddress,
                },
              };
            })}
            eventDidMount={(info) => {
              tippy(info.el, {
                content: clientEventTooltipHtml({
                  businessName: info.event.extendedProps.businessName,
                  address: info.event.extendedProps.businessAddress,
                  date: formatDate(info.event.startStr),
                  time: `${formatTime(info.event.startStr)}–${formatTime(info.event.endStr)}`,
                  color: info.event.extendedProps.eventColor,
                }),
                theme: 'ipanema-dark',
                appendTo: () => document.body,
                zIndex: 100000,
                animation: 'shift-away',
                delay: [200, 0],
                placement: 'top-start',
                maxWidth: 300,
                arrow: true,
                allowHTML: true,
              });
            }}
            eventContent={(info) => (
              <div
                style={{
                  width: '100%',
                  minHeight: 26,
                  height: '100%',
                  borderRadius: 10,
                  padding: '3px 7px',
                  overflow: 'hidden',
                  backgroundColor: info.event.extendedProps.eventColor,
                  color: '#212529',
                  fontWeight: 600,
                  fontSize: 12,
                  lineHeight: 1.2,
                }}
              >
                {info.event.title}
              </div>
            )}
          />
          </div>
        </Card>
      ) : (
        <SimpleGrid cols={{ base: 1, md: 2 }}>
          {visibleBookings.map((booking) => {
            const isArchive = tab === 'archive';
            return (
            <Card
              key={booking.id}
              radius="lg"
              padding="lg"
              shadow="sm"
              bg={isArchive ? 'gray.1' : undefined}
              style={isArchive ? { opacity: 0.78 } : undefined}
              h="100%"
            >
              <Stack h="100%">
                <Group justify="space-between" align="flex-start" wrap="nowrap">
                  <div>
                    <Title order={2} size="h4" c={isArchive ? 'dimmed' : undefined}>{booking.businessName}</Title>
                    {booking.note && (
                      <Text size="sm" fw={700} c={isArchive ? 'gray.7' : `${primaryColor}.7`} mt={2}>
                        {booking.note}
                      </Text>
                    )}
                    <Text c="dimmed" size="sm">
                      {booking.format === 'GROUP' ? 'Групповая запись' : 'Индивидуальная запись'}
                    </Text>
                  </div>
                  <Stack gap={4} align="flex-end">
                    <Badge color={isArchive ? 'gray' : bookingStatusColors[booking.status] || 'gray'}>
                      {bookingStatusLabel(booking.status)}
                    </Badge>
                    {!isArchive && booking.status === 'CONFIRMED' && (
                      <Anchor
                        component="button"
                        type="button"
                        c="red"
                        size="sm"
                        style={{ opacity: cancelling === booking.id ? 0.5 : 1 }}
                        onClick={() => {
                          if (cancelling !== booking.id) void cancel(booking.id);
                        }}
                      >
                        Отменить запись
                      </Anchor>
                    )}
                  </Stack>
                </Group>
                <Group justify="space-between" align="flex-end" mt="auto" wrap="wrap">
                  <Stack gap={4}>
                    {booking.businessAddress && (
                      <Group gap="xs" wrap="nowrap" align="flex-start">
                        <IconMapPin size={16} />
                        <Text size="sm" c={isArchive ? 'dimmed' : 'gray.7'}>
                          {booking.businessAddress}
                        </Text>
                      </Group>
                    )}
                    <Group gap="xs">
                      <IconCalendar size={18} />
                      <Text fw={600}>{formatDateTime(booking.startsAt)}</Text>
                    </Group>
                  </Stack>
                  {booking.status === 'CONFIRMED' && (
                    <Button
                      variant="light"
                      size="compact-sm"
                      onClick={() => downloadBookingIcs(booking)}
                    >
                      Добавить в календарь
                    </Button>
                  )}
                </Group>
              </Stack>
            </Card>
          );})}
        </SimpleGrid>
      )}
    </RealmShell>
  );
}
