'use client';

import { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Code,
  CopyButton,
  Grid,
  Anchor,
  Group,
  Loader,
  SimpleGrid,
  Stack,
  Table,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconCalendarStats,
  IconCalendarTime,
  IconChartBar,
  IconCopy,
  IconListDetails,
  IconUserPlus,
} from '@tabler/icons-react';
import { BarChart, PieChart } from '@mantine/charts';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import ruLocale from '@fullcalendar/core/locales/ru';
import tippy from 'tippy.js';
import 'tippy.js/dist/tippy.css';
import { PageHeading, RealmShell } from '@/components/realm-shell';
import { BookingManagementModal, type ManagedSlot } from '@/components/booking-management-modal';
import { realmFetch } from '@/lib/client-api';
import { formatDateTime, formatTime } from '@/lib/format';
import { sessionPastelColor } from '@/lib/pastel';

function dateInTimezone(value: string, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: timezone,
  }).formatToParts(new Date(value));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function dateTimeInTimezone(value: string, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZone: timezone,
  }).formatToParts(new Date(value));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}`;
}

type Overview = {
  business: { id: string; name: string; slug: string; timezone: string; publicUrl: string };
  stats: { upcomingBookings: number; pastBookings: number; cancelledBookings: number; upcomingSessions: number };
  analytics: {
    registrationsByDay: Array<{ date: string; fullDate: string; registrations: number }>;
    classBreakdown: Array<{ name: string; value: number; color: string }>;
    placementBreakdown: Array<{ name: string; value: number; color: string }>;
  };
  today: { date: string };
  calendarSlots: Array<{
    id: string;
    startsAt: string;
    endsAt: string;
    format: 'INDIVIDUAL' | 'GROUP';
    capacity: number;
    bookedCount: number;
    note: string | null;
    templateId: string | null;
    sessionGroupId: string | null;
    bookedClients: Array<{
      id: string;
      firstName: string;
      lastName: string;
      phone: string;
      status: 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';
    }>;
  }>;
  recentRegistrations: Array<{
    id: string;
    createdAt: string;
    startsAt: string;
    firstName: string;
    lastName: string;
    phone: string;
    format: 'INDIVIDUAL' | 'GROUP';
  }>;
};

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function overviewTooltipHtml(data: {
  time: string;
  note: string | null;
  type: string;
  places: string;
  color: string;
  manageHref: string;
}) {
  return `
    <div style="display:flex;align-items:center;gap:8px;font-weight:700;">
      <span style="display:inline-block;width:11px;height:11px;border-radius:999px;background:${data.color};border:1px solid rgba(255,255,255,.55);"></span>
      <span>${escapeHtml(data.time)}</span>
    </div>
    ${data.note ? `<div style="margin-top:5px;color:#f1f3f5;">${escapeHtml(data.note)}</div>` : ''}
    <div style="margin-top:5px;color:#dee2e6;">${escapeHtml(data.type)}</div>
    <div style="margin-top:2px;color:#dee2e6;">${escapeHtml(data.places)}</div>
    <a
      href="${escapeHtml(data.manageHref)}"
      data-manage-bookings
      onclick="event.stopPropagation()"
      onmousedown="event.stopPropagation()"
      style="display:inline-block;margin-top:10px;color:#74c0fc;font:inherit;font-weight:700;text-decoration:none;"
    >
      Управлять записями
    </a>
  `;
}

export default function BusinessDashboardPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [managing, setManaging] = useState<{
    slots: Overview['calendarSlots'];
    initialSlotId: string | null;
    title: string;
  } | null>(null);

  const load = async () => {
    try {
      setData(await realmFetch<Overview>('BUSINESS', '/api/business/overview'));
    } catch (error) {
      notifications.show({ title: 'Ошибка', message: String(error), color: 'red' });
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openManageSlot = (slot: Overview['calendarSlots'][number]) => {
    const slots = slot.templateId
      ? data?.calendarSlots.filter((item) => item.templateId === slot.templateId) ?? []
      : slot.sessionGroupId
        ? data?.calendarSlots.filter((item) => item.sessionGroupId === slot.sessionGroupId) ?? []
        : [slot];
    setManaging({
      slots,
      initialSlotId: slot.id,
      title: slot.note || 'Управление записями',
    });
  };

  useEffect(() => {
    if (!data || managing) return;
    const slotId = new URLSearchParams(window.location.search).get('manageSlot');
    if (!slotId) return;
    const slot = data.calendarSlots.find((item) => item.id === slotId);
    if (!slot) return;
    openManageSlot(slot);
    const url = new URL(window.location.href);
    url.searchParams.delete('manageSlot');
    window.history.replaceState({}, '', url);
    // The effect only reacts to freshly loaded overview data from a manage link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  return (
    <RealmShell
      realm="BUSINESS"
      title="Кабинет бизнеса"
      navItems={[
        { href: '/business/dashboard', label: 'Обзор' },
        { href: '/business/schedule', label: 'Расписание' },
        { href: '/business/bookings', label: 'Записи' },
      ]}
    >
      {!data ? <Group justify="center" py="xl"><Loader /></Group> : (
        <>
          <PageHeading
            title={data.business.name}
            description="Обзорная информация по бизнесу"
            action={
              <Button component="a" href="/business/schedule">
                Настроить расписание
              </Button>
            }
          />
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
            {[
              { label: 'Будущие записи', value: data.stats.upcomingBookings, icon: IconUserPlus },
              { label: 'Прошедшие записи', value: data.stats.pastBookings, icon: IconListDetails },
              { label: 'Отмены', value: data.stats.cancelledBookings, icon: IconCalendarStats },
              { label: 'Занятий', value: data.stats.upcomingSessions, icon: IconCalendarStats },
            ].map((metric) => {
              const Icon = metric.icon;
              return (
                <Card key={metric.label} radius="lg" padding="lg">
                  <Group justify="space-between">
                    <div>
                      <Text c="dimmed" size="sm">{metric.label}</Text>
                      <Title order={2}>{metric.value}</Title>
                    </div>
                    <ThemeIcon variant="light" color="teal" size={42} radius="lg">
                      <Icon size={22} />
                    </ThemeIcon>
                  </Group>
                </Card>
              );
            })}
          </SimpleGrid>
          <Card radius="lg" padding="xl">
            <Stack>
              <Title order={2} size="h3">Публичная ссылка</Title>
              <Text c="dimmed">Клиенты регистрируются на данной странице</Text>
              <Code block style={{ width: '100%', overflow: 'hidden' }}>
                {data.business.publicUrl}
              </Code>
              <Group>
                <CopyButton value={data.business.publicUrl}>
                  {({ copied, copy }) => (
                    <Button variant="light" onClick={copy} leftSection={<IconCopy size={16} />}>
                      {copied ? 'Скопировано' : 'Скопировать'}
                    </Button>
                  )}
                </CopyButton>
                <Anchor href={data.business.publicUrl} target="_blank" fw={700}>
                  Открыть календарь
                </Anchor>
              </Group>
              <Text size="sm" c="dimmed">Часовой пояс: {data.business.timezone}</Text>
            </Stack>
          </Card>

          <Grid>
            <Grid.Col span={{ base: 12, lg: 7 }}>
              <Card radius="lg" padding="xl" h="100%">
                <Stack>
                  <Group justify="space-between">
                    <div>
                      <Title order={2} size="h3">Аналитика</Title>
                      <Text c="dimmed" size="sm">Регистрации за последние 14 дней и заполненность занятий.</Text>
                    </div>
                    <ThemeIcon size={42} radius="lg" variant="light">
                      <IconChartBar size={22} />
                    </ThemeIcon>
                  </Group>
                  <Stack gap="xl">
                    <div>
                      <Text fw={600} mb="sm">Регистрации по дням</Text>
                      <BarChart
                        h={260}
                        data={data.analytics.registrationsByDay}
                        dataKey="date"
                        series={[{ name: 'registrations', label: 'Регистрации', color: 'teal.6' }]}
                        gridAxis="y"
                        tickLine="y"
                      />
                    </div>
                    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xl">
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
                        <Text fw={600} mb="sm" ta="center">Сессии с регистрациями и без</Text>
                        <PieChart h={260} data={data.analytics.classBreakdown} withLabels withTooltip />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
                        <Text fw={600} mb="sm" ta="center">Места с регистрацией и свободные</Text>
                        <PieChart h={260} data={data.analytics.placementBreakdown} withLabels withTooltip />
                      </div>
                    </SimpleGrid>
                  </Stack>
                </Stack>
              </Card>
            </Grid.Col>
            <Grid.Col span={{ base: 12, lg: 5 }}>
              <Card radius="lg" padding="lg" h="100%">
                <Stack gap="sm">
                  <Group justify="space-between">
                    <div>
                      <Title order={2} size="h3">Календарь</Title>
                      <Text c="dimmed" size="sm">Переключайте дни стрелками</Text>
                    </div>
                    <ThemeIcon size={42} radius="lg" variant="light" color="blue">
                      <IconCalendarTime size={22} />
                    </ThemeIcon>
                  </Group>
                  <div className="overview-calendar">
                  <FullCalendar
                    plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
                    initialView="timeGridDay"
                    initialDate={data.calendarSlots[0]
                      ? dateInTimezone(data.calendarSlots[0].startsAt, data.business.timezone)
                      : data.today.date}
                    locale={ruLocale}
                    timeZone={data.business.timezone}
                    firstDay={1}
                    headerToolbar={{ left: 'prev,next today', center: 'title', right: '' }}
                    buttonText={{ today: 'Сегодня' }}
                    height="auto"
                    contentHeight={500}
                    allDaySlot={false}
                    slotMinTime="09:00:00"
                    slotMaxTime="22:00:00"
                    nowIndicator
                    dateIncrement={{ days: 1 }}
                    events={data.calendarSlots.map((slot) => {
                      const formatLabel = slot.format === 'GROUP' ? 'Групповое' : 'Индивидуальное';
                      const shortCode = slot.format === 'GROUP' ? `Г-${slot.bookedCount}/${slot.capacity}` : 'И';
                      const title = slot.note
                        ? `${formatTime(slot.startsAt)} · ${shortCode} · ${slot.note}`
                        : `${formatTime(slot.startsAt)} · ${formatLabel} · ${slot.bookedCount}/${slot.capacity}`;
                      const colorKey = slot.templateId
                        ? `template:${slot.templateId}`
                        : slot.sessionGroupId
                          ? `group:${slot.sessionGroupId}`
                          : `slot:${slot.id}`;
                      return {
                        id: slot.id,
                        title,
                        start: dateTimeInTimezone(slot.startsAt, data.business.timezone),
                        end: dateTimeInTimezone(slot.endsAt, data.business.timezone),
                        backgroundColor: 'transparent',
                        borderColor: 'transparent',
                        textColor: '#343a40',
                        extendedProps: { pastelColor: sessionPastelColor(colorKey) },
                      };
                    })}
                    eventContent={(info) => (
                      <div
                        style={{
                          width: '100%',
                          minHeight: 26,
                          height: '100%',
                          borderRadius: 10,
                          padding: '3px 7px',
                          overflow: 'hidden',
                          backgroundColor: info.event.extendedProps.pastelColor,
                          color: '#343a40',
                          fontWeight: 600,
                          fontSize: 12,
                          lineHeight: 1.2,
                        }}
                      >
                        {info.event.title}
                      </div>
                    )}
                    eventDidMount={(info) => {
                      const slot = data.calendarSlots.find((item) => item.id === info.event.id);
                      tippy(info.el, {
                        content: overviewTooltipHtml({
                          time: `${formatTime(slot?.startsAt ?? '')}`,
                          note: slot?.note ?? null,
                          type: slot?.format === 'GROUP' ? 'Групповое' : 'Индивидуальное',
                          places: slot?.format === 'GROUP'
                            ? `Занято ${slot.bookedCount} из ${slot.capacity}`
                            : slot?.bookedCount
                              ? 'Есть запись'
                              : 'Свободно',
                          color: info.event.extendedProps.pastelColor,
                          manageHref: `/business/dashboard?manageSlot=${info.event.id}`,
                        }),
                        theme: 'ipanema-dark',
                        appendTo: () => document.body,
                        zIndex: 100000,
                        animation: 'shift-away',
                        delay: [200, 0],
                        placement: 'top-start',
                        maxWidth: 320,
                        arrow: true,
                        allowHTML: true,
                        interactive: true,
                      });
                    }}
                  />
                  </div>
                </Stack>
              </Card>
            </Grid.Col>
          </Grid>

          <Card radius="lg" padding="xl">
            <Title order={2} size="h3" mb="lg">Последние регистрации</Title>
            <Table.ScrollContainer minWidth={780}>
              <Table striped highlightOnHover verticalSpacing="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Дата занятия</Table.Th>
                    <Table.Th>Клиент</Table.Th>
                    <Table.Th>Телефон</Table.Th>
                    <Table.Th>Дата регистрации</Table.Th>
                    <Table.Th>Формат</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {data.recentRegistrations.map((registration) => (
                    <Table.Tr key={registration.id}>
                      <Table.Td><Text fw={600}>{formatDateTime(registration.startsAt)}</Text></Table.Td>
                      <Table.Td>{registration.firstName} {registration.lastName}</Table.Td>
                      <Table.Td>{registration.phone}</Table.Td>
                      <Table.Td>{formatDateTime(registration.createdAt)}</Table.Td>
                      <Table.Td>
                        <Badge color={registration.format === 'GROUP' ? 'violet' : 'blue'}>
                          {registration.format === 'GROUP' ? 'Групповой' : 'Индивидуальный'}
                        </Badge>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
            {data.recentRegistrations.length === 0 && (
              <Text c="dimmed" mt="md">Регистраций пока нет.</Text>
            )}
          </Card>
        </>
      )}

      <BookingManagementModal
        opened={Boolean(managing)}
        onClose={() => setManaging(null)}
        title={managing?.title}
        timezone={data?.business.timezone ?? 'Europe/Moscow'}
        slots={(managing?.slots ?? []).map((slot): ManagedSlot => ({
          id: slot.id,
          startsAt: slot.startsAt,
          format: slot.format,
          capacity: slot.capacity,
          bookedCount: slot.bookedCount,
          note: slot.note,
          bookings: slot.bookedClients,
        }))}
        initialSlotId={managing?.initialSlotId}
        onChanged={load}
      />
    </RealmShell>
  );
}
