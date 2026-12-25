'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Anchor,
  Avatar,
  Badge,
  Button,
  Card,
  Container,
  Divider,
  Grid,
  Group,
  Loader,
  Modal,
  Paper,
  SimpleGrid,
  Stack,
  Tabs,
  Text,
  TextInput,
  ThemeIcon,
  Title,
  useMantineTheme,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { modals } from '@mantine/modals';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import ruLocale from '@fullcalendar/core/locales/ru';
import tippy from 'tippy.js';
import 'tippy.js/dist/tippy.css';
import {
  IconCalendarEvent,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconPhone,
  IconUser,
} from '@tabler/icons-react';
import { clearTokens, getTokens, publicFetch, realmFetch, saveTokens } from '@/lib/client-api';
import { formatDate, formatTime } from '@/lib/format';
import { formatPhone, isRussianPhone } from '@/lib/phone';
import { PhoneInput } from '@/components/phone-input';
import { useResendCountdown } from '@/hooks/use-resend-countdown';

type Slot = {
  id: string;
  startsAt: string;
  endsAt: string;
  format: 'INDIVIDUAL' | 'GROUP';
  capacity: number;
  bookedCount: number;
  available: boolean;
  note: string | null;
};

type Day = {
  id: string;
  date: string;
  status: string;
  slots: Slot[];
};

type ClientAccount = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
};

type PublicData = {
  business: { id: string; name: string; slug: string; address: string | null; timezone: string };
  days: Day[];
};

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

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function publicSlotTooltipHtml(data: {
  date: string;
  time: string;
  note: string | null;
  type: string;
  freePlaces: string;
  address: string | null;
  color: string;
}) {
  return `
    <div style="display:flex;align-items:center;gap:8px;font-weight:700;">
      <span style="display:inline-block;width:11px;height:11px;border-radius:999px;background:${data.color};border:1px solid rgba(255,255,255,.55);"></span>
      <span>${escapeHtml(data.date)}</span>
    </div>
    <div style="margin-top:3px;color:#e9ecef;">${escapeHtml(data.time)}</div>
    ${data.note ? `<div style="margin-top:5px;color:#f1f3f5;">${escapeHtml(data.note)}</div>` : ''}
    <div style="margin-top:5px;color:#dee2e6;">${escapeHtml(data.type)}</div>
    <div style="margin-top:2px;color:#dee2e6;">${escapeHtml(data.freePlaces)}</div>
    ${data.address ? `<div style="margin-top:2px;color:#dee2e6;">${escapeHtml(data.address)}</div>` : ''}
  `;
}

export function PublicBookingPage({ slug }: { slug: string }) {
  const theme = useMantineTheme();
  const primaryColor = theme.primaryColor;
  const [data, setData] = useState<PublicData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<Day | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '', code: '' });
  const [clientAccount, setClientAccount] = useState<ClientAccount | null>(null);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [restoringDeletedAccount, setRestoringDeletedAccount] = useState(false);
  const [identifying, setIdentifying] = useState(false);
  const [scheduleView, setScheduleView] = useState<'soon' | 'month' | 'week'>('soon');
  const [bookedStartsAt, setBookedStartsAt] = useState<string[]>([]);
  const [clientBookingsByStart, setClientBookingsByStart] = useState<Record<string, string>>({});
  const [codeRequested, setCodeRequested] = useState(false);
  const datesScrollRef = useRef<HTMLDivElement>(null);
  const [datesScroll, setDatesScroll] = useState({ left: false, right: false });
  const {
    remaining: resendRemaining,
    canResend,
    startCooldown,
    resetCooldown,
  } = useResendCountdown(30);
  const codeInputRef = useRef<HTMLInputElement>(null);

  const updateDatesScroll = useCallback(() => {
    const element = datesScrollRef.current;
    if (!element) return;
    const left = element.scrollLeft > 2;
    const right = element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
    setDatesScroll((current) => (
      current.left === left && current.right === right ? current : { left, right }
    ));
  }, []);

  const scrollDates = (direction: -1 | 1) => {
    const element = datesScrollRef.current;
    if (!element) return;
    element.scrollBy({
      left: direction * Math.max(180, element.clientWidth * 0.7),
      behavior: 'smooth',
    });
  };

  useEffect(() => {
    const frame = requestAnimationFrame(updateDatesScroll);
    window.addEventListener('resize', updateDatesScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', updateDatesScroll);
    };
  }, [updateDatesScroll, data?.days.length, scheduleView]);

  const load = useCallback(async () => {
    try {
      const result = await publicFetch<PublicData>(`/api/public/${slug}`);
      setData(result);
      setSelectedDay((current) =>
        result.days.find((day) => day.date === current?.date) ?? result.days[0] ?? null,
      );
    } catch (loadError) {
      setError(String(loadError));
    }
  }, [slug]);

  const loadClientBookings = useCallback(async () => {
    if (!getTokens('CLIENT')) {
      setBookedStartsAt([]);
      setClientBookingsByStart({});
      return;
    }

    try {
      const result = await realmFetch<{
        bookings: Array<{ id: string; businessSlug: string; startsAt: string; status: string }>;
      }>('CLIENT', '/api/client/bookings');
      const confirmed = result.bookings.filter(
        (booking) => booking.businessSlug === slug && booking.status === 'CONFIRMED',
      );
      setBookedStartsAt(confirmed.map((booking) => booking.startsAt));
      setClientBookingsByStart(
        Object.fromEntries(confirmed.map((booking) => [booking.startsAt, booking.id])),
      );
    } catch {
      setBookedStartsAt([]);
      setClientBookingsByStart({});
    }
  }, [slug]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!getTokens('CLIENT')) return;
    realmFetch<{ account: ClientAccount }>('CLIENT', '/api/auth/me')
      .then((result) => setClientAccount(result.account))
      .catch(() => setClientAccount(null));
  }, []);

  useEffect(() => {
    if (clientAccount) {
      void loadClientBookings();
    } else {
      setBookedStartsAt([]);
      setClientBookingsByStart({});
    }
  }, [clientAccount, loadClientBookings]);

  const requestCode = async () => {
    if (!isRussianPhone(form.phone)) {
      notifications.show({ title: 'Проверьте телефон', message: 'Введите корректный номер', color: 'red' });
      return;
    }

    try {
      const response = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ realm: 'CLIENT', phone: form.phone, purpose: 'register' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Не удалось отправить код');
      setCodeRequested(true);
      startCooldown();
      requestAnimationFrame(() => codeInputRef.current?.focus());
      notifications.show({ title: 'SMS отправлена', message: 'Тестовый код: 0000', color: primaryColor });
    } catch (codeError) {
      notifications.show({ title: 'Ошибка', message: String(codeError), color: 'red' });
    }
  };

  const resetBookingState = () => {
    setPhoneVerified(false);
    setRestoringDeletedAccount(false);
    setCodeRequested(false);
    resetCooldown();
    setForm({ firstName: '', lastName: '', phone: '', code: '' });
  };

  const closeBookingModal = () => {
    setSelectedSlot(null);
    resetBookingState();
  };

  const changePhone = async () => {
    const tokens = getTokens('CLIENT');
    if (tokens) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      }).catch(() => undefined);
    }
    clearTokens('CLIENT');
    setClientAccount(null);
    setPhoneVerified(false);
    setRestoringDeletedAccount(false);
    setCodeRequested(false);
    resetCooldown();
    setForm({ firstName: '', lastName: '', phone: '', code: '' });
  };

  const identifyClient = async () => {
    if (!isRussianPhone(form.phone) || form.code !== '0000') {
      notifications.show({ title: 'Проверьте данные', message: 'Укажите телефон и код 0000', color: 'red' });
      return;
    }

    setIdentifying(true);
    try {
      const response = await fetch('/api/auth/client/identify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: form.phone, code: form.code }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Не удалось подтвердить телефон');

      setPhoneVerified(true);
      if (result.exists) {
        setRestoringDeletedAccount(false);
        saveTokens('CLIENT', result.tokens);
        setClientAccount(result.account);
      } else {
        setRestoringDeletedAccount(Boolean(result.deleted));
      }
    } catch (identifyError) {
      notifications.show({ title: 'Ошибка подтверждения', message: String(identifyError), color: 'red' });
    } finally {
      setIdentifying(false);
    }
  };

  const book = async () => {
    if (!selectedSlot) return;
    setSubmitting(true);
    try {
      const body = clientAccount
        ? { slotId: selectedSlot.id }
        : { slotId: selectedSlot.id, ...form };
      const result = await realmFetch<{
        booking: { id: string; startsAt: string; businessName: string };
        tokens: { accessToken: string; refreshToken: string } | null;
        account: ClientAccount | null;
      }>('CLIENT', `/api/public/${slug}/book`, {
        method: 'POST',
        body: JSON.stringify(body),
      });

      if (result.tokens) saveTokens('CLIENT', result.tokens);
      if (result.account) setClientAccount(result.account);
      setSuccess(`Вы записаны на ${formatDate(selectedSlot.startsAt)}, ${formatTime(selectedSlot.startsAt)}`);
      setSelectedSlot(null);
      resetBookingState();
      await Promise.all([load(), loadClientBookings()]);
    } catch (bookError) {
      notifications.show({ title: 'Ошибка записи', message: String(bookError), color: 'red' });
    } finally {
      setSubmitting(false);
    }
  };

  const confirmCancelBooking = (bookingId: string) => {
    modals.openConfirmModal({
      title: 'Отменить запись?',
      centered: true,
      children: (
        <Text size="sm">
          Вы уверены, что хотите отменить эту запись? Место станет доступно другим клиентам.
        </Text>
      ),
      labels: { confirm: 'Да, отменить', cancel: 'Нет' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await realmFetch('CLIENT', `/api/client/bookings/${bookingId}/cancel`, { method: 'POST' });
          notifications.show({ title: 'Запись отменена', message: 'Место освобождено', color: 'green' });
          setSelectedSlot(null);
          resetBookingState();
          await Promise.all([load(), loadClientBookings()]);
        } catch (error) {
          notifications.show({ title: 'Не удалось отменить запись', message: String(error), color: 'red' });
        }
      },
    });
  };

  const dayHasClientBooking = (day: Day) =>
    day.slots.some((slot) => bookedStartsAt.includes(slot.startsAt));
  const selectedDayHasClientBooking = selectedDay ? dayHasClientBooking(selectedDay) : false;
  const selectedBookingId = selectedSlot ? clientBookingsByStart[selectedSlot.startsAt] : undefined;

  if (error) {
    return (
      <Container size="sm" py={100}>
        <Alert color="red" title="Календарь недоступен">{error}</Alert>
      </Container>
    );
  }

  if (!data) {
    return <Group justify="center" py={140}><Loader /></Group>;
  }

  const availableCount = data.days.reduce(
    (sum, day) => sum + day.slots.filter((slot) => slot.available).length,
    0,
  );
  const futureClassCount = data.days.reduce((sum, day) => sum + day.slots.length, 0);
  const hasFutureClasses = futureClassCount > 0;

  return (
    <main className="public-booking-page">
      <Container size="lg" py={{ base: 24, md: 56 }}>
        <Group justify="space-between" mb="xl">
          <Badge size="lg" variant="light" color={primaryColor}>Онлайн-запись</Badge>
          <Group gap="sm" wrap="wrap">
            <Button component="a" href="/client/bookings" variant="subtle" size="sm">Мои записи</Button>
            <Button component="a" href="/" variant="subtle" size="sm">На главную</Button>
          </Group>
        </Group>

        <Paper className="hero-surface" radius={24} p={{ base: 'lg', md: 40 }} bg="white" shadow="sm">
          <Grid>
            <Grid.Col span={{ base: 12, md: 7 }}>
              <ThemeIcon size={54} radius="xl" color={primaryColor} variant="light">
                <IconCalendarEvent size={30} />
              </ThemeIcon>
              <Title order={1} fz={{ base: 32, md: 46 }} mt="md">{data.business.name}</Title>
              <Text c="dimmed" size="lg" mt="xs">
                Выберите свободное время. Продолжительность каждой записи — 60 минут.
              </Text>
              <Group mt="lg">
                <Badge variant="light" leftSection={<IconClock size={14} />}>{data.business.timezone}</Badge>
                <Badge variant="light" color="blue">Доступно {availableCount} занятий</Badge>
              </Group>
            </Grid.Col>
            <Grid.Col span={{ base: 12, md: 5 }}>
              <Card bg={`${primaryColor}.0`} radius="lg" p="lg">
                <Group gap="sm">
                  <IconCheck size={22} />
                  <Text fw={700}>Как записаться</Text>
                </Group>
                <Text size="sm" mt="xs">
                  {clientAccount
                    ? 'Выберите дату и подтвердите запись.'
                    : 'Выберите дату и время, укажите имя, фамилию и телефон.'}
                </Text>
              </Card>
            </Grid.Col>
          </Grid>
        </Paper>

        {success && (
          <Alert color={primaryColor} title="Запись создана" mt="lg" icon={<IconCheck size={18} />}>
            {success}. <Text component="a" href="/client/bookings" fw={700}>Открыть мои записи</Text>
          </Alert>
        )}

        {!hasFutureClasses ? (
          <Paper radius="lg" p={{ base: 'xl', md: 48 }} mt="lg" bg="white" shadow="sm">
            <Stack align="center" gap="lg">
              <Avatar size={96} radius="50%" color={primaryColor} variant="light">
                <span style={{ fontSize: 48, lineHeight: 1 }}>😕</span>
              </Avatar>
              <Text size="lg" fw={600} ta="center" maw={560}>
                К сожалению, нет ни одного доступного для записи занятия. Попробуйте заглянуть позже.
              </Text>
            </Stack>
          </Paper>
        ) : (
        <Card radius="lg" p="xl" mt="lg">
          <Tabs
            value={scheduleView}
            onChange={(value) => setScheduleView((value as 'soon' | 'month' | 'week') ?? 'soon')}
            variant="pills"
            color={primaryColor}
            radius="xl"
          >
            <Tabs.List
              grow
              mb="xl"
              style={{
                width: '100%',
                padding: 4,
                borderRadius: 999,
                background: 'var(--mantine-color-gray-1)',
              }}
            >
              <Tabs.Tab value="soon" fw={700} style={{ minHeight: 44, whiteSpace: 'normal' }}>
                На ближайшее время
              </Tabs.Tab>
              <Tabs.Tab value="month" fw={700} style={{ minHeight: 44, whiteSpace: 'normal' }}>
                Расписание на месяц
              </Tabs.Tab>
              <Tabs.Tab value="week" fw={700} style={{ minHeight: 44, whiteSpace: 'normal' }}>
                Расписание на неделю
              </Tabs.Tab>
            </Tabs.List>

            {scheduleView === 'soon' && (
              <div className="booking-view-transition" key="soon">
                <Title order={2} size="h3">Выберите дату занятия</Title>
                <div
                  className={[
                    'booking-dates-scroll-shell',
                    datesScroll.left ? 'has-left' : '',
                    datesScroll.right ? 'has-right' : '',
                  ].filter(Boolean).join(' ')}
                >
                  <button
                    type="button"
                    className="booking-dates-scroll-button booking-dates-scroll-left"
                    aria-label="Предыдущие даты"
                    disabled={!datesScroll.left}
                    onClick={() => scrollDates(-1)}
                  >
                    <IconChevronLeft size={18} />
                  </button>
                  <div
                    ref={datesScrollRef}
                    className="booking-dates-scroll-area"
                    onScroll={updateDatesScroll}
                  >
                    <Group wrap="nowrap">
                      {data.days.map((day) => (
                        <Button
                          key={day.id}
                          variant={selectedDay?.id === day.id ? 'filled' : 'light'}
                          color={primaryColor}
                          onClick={() => setSelectedDay(day)}
                          miw={150}
                          h="auto"
                          py="sm"
                        >
                          <Stack gap={0} align="center">
                            <Text size="xs">{new Intl.DateTimeFormat('ru-RU', { weekday: 'short' }).format(new Date(`${day.date}T00:00:00`))}</Text>
                            <Text fw={700} size="lg">{new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(new Date(`${day.date}T00:00:00`))}</Text>
                            {dayHasClientBooking(day) && (
                              <Badge size="xs" variant="white" color={primaryColor} mt={3}>
                                Вы записаны
                              </Badge>
                            )}
                          </Stack>
                        </Button>
                      ))}
                    </Group>
                  </div>
                  <button
                    type="button"
                    className="booking-dates-scroll-button booking-dates-scroll-right"
                    aria-label="Следующие даты"
                    disabled={!datesScroll.right}
                    onClick={() => scrollDates(1)}
                  >
                    <IconChevronRight size={18} />
                  </button>
                </div>

                <Divider mb="xl" />
                <Title order={2} size="h3">Выберите доступное время занятия</Title>
                <Group gap="sm" mt={6}>
                  <Text c="dimmed">{selectedDay ? formatDate(`${selectedDay.date}T00:00:00`) : 'Нет доступных дат'}</Text>
                  {selectedDayHasClientBooking && <Badge color={primaryColor}>Вы записаны</Badge>}
                </Group>
                <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} mt="md">
                  {selectedDay?.slots.map((slot) => (
                    <Button
                      key={slot.id}
                      variant={slot.available || clientBookingsByStart[slot.startsAt] ? 'light' : 'default'}
                      color={slot.available || clientBookingsByStart[slot.startsAt] ? primaryColor : 'gray'}
                      disabled={!slot.available && !clientBookingsByStart[slot.startsAt]}
                      onClick={() => {
                        setSelectedSlot(slot);
                        setPhoneVerified(false);
                      }}
                      h="100%"
                      mih={128}
                      py="md"
                      styles={{ label: { width: '100%', height: '100%' } }}
                    >
                      <Stack h="100%" justify="center" align="center" gap={4}>
                        <Text fw={700}>{formatTime(slot.startsAt)}</Text>
                        {slot.note && (
                          <Text
                            size="xs"
                            fw={700}
                            ta="center"
                            lineClamp={2}
                            title={slot.note}
                            px={6}
                            py={2}
                            style={{
                              borderRadius: 6,
                              background: 'rgba(255,255,255,.62)',
                              color: 'var(--mantine-color-dark-8)',
                            }}
                          >
                            {slot.note}
                          </Text>
                        )}
                        <Text size="xs">
                          {slot.format === 'GROUP'
                            ? `Свободно ${Math.max(0, slot.capacity - slot.bookedCount)} из ${slot.capacity}`
                            : slot.available ? 'Свободно' : 'Занято'}
                        </Text>
                        {bookedStartsAt.includes(slot.startsAt) && (
                          <Badge size="xs" variant="white" color={primaryColor}>
                            Вы записаны
                          </Badge>
                        )}
                      </Stack>
                    </Button>
                  ))}
                </SimpleGrid>
                {selectedDay?.slots.length === 0 && <Text c="dimmed">На этот день свободных мест нет.</Text>}
              </div>
            )}

            {(scheduleView === 'month' || scheduleView === 'week') && (
              <div className="booking-view-transition booking-calendar-scroll" key={scheduleView}>
              <FullCalendar
                key={scheduleView}
                plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
                initialView={scheduleView === 'month' ? 'dayGridMonth' : 'timeGridWeek'}
                locale={ruLocale}
                timeZone={data.business.timezone}
                firstDay={1}
                headerToolbar={{ left: 'prev,next today', center: 'title', right: '' }}
                buttonText={{ today: 'Сегодня' }}
                height="auto"
                contentHeight={680}
                allDaySlot={false}
                slotMinTime="07:00:00"
                slotMaxTime="22:00:00"
                nowIndicator
                events={data.days.flatMap((day) =>
                  day.slots.map((slot) => {
                    const freePlaces = Math.max(0, slot.capacity - slot.bookedCount);
                    const eventColor = slot.available ? '#FFD8A8' : '#DEE2E6';
                    return {
                      id: slot.id,
                      title: `${formatTime(slot.startsAt)} · ${
                        slot.format === 'GROUP' ? `Г-${freePlaces}/${slot.capacity}` : 'И'
                      }`,
                      start: dateTimeInTimezone(slot.startsAt, data.business.timezone),
                      end: dateTimeInTimezone(slot.endsAt, data.business.timezone),
                      backgroundColor: 'transparent',
                      borderColor: 'transparent',
                      textColor: '#343a40',
                      extendedProps: {
                        available: slot.available,
                        bookedByClient: bookedStartsAt.includes(slot.startsAt),
                        eventColor,
                        date: formatDate(slot.startsAt),
                        time: `${formatTime(slot.startsAt)}–${formatTime(slot.endsAt)}`,
                        note: slot.note,
                        type: slot.format === 'GROUP' ? 'Групповое' : 'Индивидуальное',
                        freePlaces:
                          freePlaces > 0 ? `Свободно мест: ${freePlaces}` : 'Свободных мест нет',
                        address: data.business.address,
                      },
                    };
                  }),
                )}
                eventClick={(info) => {
                  info.jsEvent.preventDefault();
                  const slot = data.days.flatMap((day) => day.slots).find((item) => item.id === info.event.id);
                  if (!slot) return;
                  if (clientBookingsByStart[slot.startsAt]) {
                    setSelectedSlot(slot);
                    return;
                  }
                  if (!slot.available) return;
                  setSelectedSlot(slot);
                  setPhoneVerified(false);
                }}
                eventDidMount={(info) => {
                  tippy(info.el, {
                    content: publicSlotTooltipHtml({
                      date: info.event.extendedProps.date,
                      time: info.event.extendedProps.time,
                      note: info.event.extendedProps.note,
                      type: info.event.extendedProps.type,
                      freePlaces: info.event.extendedProps.freePlaces,
                      address: info.event.extendedProps.address,
                      color: info.event.extendedProps.eventColor,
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
                      color: info.event.extendedProps.available ? '#343a40' : '#868e96',
                      fontWeight: 600,
                      fontSize: 12,
                      lineHeight: 1.2,
                      cursor: info.event.extendedProps.available ? 'pointer' : 'not-allowed',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                      <span>{info.event.title}</span>
                      {info.event.extendedProps.bookedByClient && (
                        <span
                          style={{
                            padding: '1px 5px',
                            borderRadius: 999,
                            background: 'rgba(255,255,255,.8)',
                            color: '#d9480f',
                            fontSize: 9,
                            fontWeight: 800,
                          }}
                        >
                          Вы записаны
                        </span>
                      )}
                    </div>
                  </div>
                )}
              />
              </div>
            )}
          </Tabs>
        </Card>
        )}

      </Container>

      <Modal
        opened={Boolean(selectedSlot)}
        onClose={closeBookingModal}
        title={selectedBookingId ? 'Вы записаны' : 'Подтверждение записи'}
        size="md"
        centered
      >
        {selectedSlot && (
          <Stack>
            <Paper
              radius="lg"
              p="md"
              withBorder
              style={{ borderColor: `var(--mantine-color-${primaryColor}-2)` }}
              bg={`${primaryColor}.0`}
            >
              <Text fw={900} fz={{ base: 24, sm: 30 }} c={`${primaryColor}.8`} ta="center" lh={1.15}>
                {data.business.name}
              </Text>
            </Paper>
            <Paper withBorder radius="lg" p="md" bg="gray.0">
                <Stack gap="xs">
                  <Group align="flex-start" wrap="nowrap">
                    <Text fw={700} w={110}>Тип</Text>
                    <Text>{selectedSlot.format === 'GROUP' ? 'Групповое' : 'Индивидуальное'}</Text>
                  </Group>
                  {selectedSlot.note && (
                    <Group align="flex-start" wrap="nowrap">
                      <Text fw={700} w={110}>Примечание</Text>
                      <Text>{selectedSlot.note}</Text>
                    </Group>
                  )}
                  {data.business.address && (
                    <Group align="flex-start" wrap="nowrap">
                      <Text fw={700} w={110}>Адрес</Text>
                      <Text>{data.business.address}</Text>
                    </Group>
                  )}
                </Stack>
              </Paper>
            <Alert color={primaryColor} variant="light" icon={<IconCalendarEvent size={18} />}>
              {formatDate(selectedSlot.startsAt)}, {formatTime(selectedSlot.startsAt)}–{formatTime(selectedSlot.endsAt)}
            </Alert>
            {selectedBookingId ? (
              <>
                <Alert color={primaryColor} variant="light" icon={<IconCheck size={18} />}>
                  Вы записаны на это занятие.
                </Alert>
                <Group grow>
                  <Button color="red" onClick={() => confirmCancelBooking(selectedBookingId)}>
                    Отменить запись
                  </Button>
                  <Button onClick={closeBookingModal}>
                    Не отменять
                  </Button>
                </Group>
              </>
            ) : clientAccount ? (
              <>
                <Alert color={primaryColor} variant="light" icon={<IconUser size={18} />}>
                  <Stack gap={4}>
                    <Text fw={700}>
                      {clientAccount.firstName} {clientAccount.lastName}
                    </Text>
                    <Text>
                      телефон <b>{formatPhone(clientAccount.phone)}</b>
                    </Text>
                  </Stack>
                </Alert>
                <Anchor component="button" type="button" size="sm" ta="left" onClick={changePhone}>
                  Сменить номер телефона
                </Anchor>
                <Group grow>
                  <Button onClick={book} loading={submitting} size="md">
                    Подтвердить
                  </Button>
                  <Button variant="subtle" color="gray" size="sm" onClick={closeBookingModal}>
                    Отменить
                  </Button>
                </Group>
              </>
            ) : !phoneVerified ? (
              <>
                <Text c="dimmed" size="sm">
                  Сначала подтвердите телефон. Если аккаунт уже есть, система подставит сохранённые данные.
                </Text>
                <PhoneInput
                  label="Телефон"
                  placeholder="+7 (999) 123-45-67"
                  leftSection={<IconPhone size={16} />}
                  value={form.phone}
                  onValueChange={(phone) => {
                    setForm({ ...form, phone, code: '' });
                    setRestoringDeletedAccount(false);
                    setCodeRequested(false);
                    resetCooldown();
                  }}
                />
                <Group align="flex-end" wrap="nowrap">
                  <TextInput
                    ref={codeInputRef}
                    label="Код из SMS"
                    placeholder="0000"
                    maxLength={4}
                    style={{ flex: 1 }}
                    value={form.code}
                    onChange={(event) => setForm({ ...form, code: event.currentTarget.value })}
                  />
                  <Button
                    variant="light"
                    onClick={requestCode}
                    w={168}
                    disabled={!isRussianPhone(form.phone) || !canResend}
                  >
                    {canResend ? 'Получить код' : `Повтор через ${resendRemaining}с`}
                  </Button>
                </Group>
                <Group grow>
                  <Button onClick={identifyClient} loading={identifying} disabled={!codeRequested} size="md">
                    Продолжить
                  </Button>
                  <Button variant="subtle" color="gray" size="sm" onClick={closeBookingModal}>
                    Отменить
                  </Button>
                </Group>
              </>
            ) : (
              <>
                <Alert
                  color={restoringDeletedAccount ? 'orange' : primaryColor}
                  variant="light"
                  icon={<IconCheck size={18} />}
                >
                  {restoringDeletedAccount ? (
                    <>
                      Телефон <b>{formatPhone(form.phone)}</b> подтверждён. Аккаунт был удалён:
                      после записи он будет восстановлен, а прежние записи очищены. Укажите имя и фамилию.
                    </>
                  ) : (
                    <>
                      Телефон <b>{formatPhone(form.phone)}</b> подтверждён. Заполните имя и фамилию для нового аккаунта.
                    </>
                  )}
                </Alert>
                <SimpleGrid cols={2}>
                  <TextInput
                    label="Имя"
                    leftSection={<IconUser size={16} />}
                    value={form.firstName}
                    onChange={(event) => setForm({ ...form, firstName: event.currentTarget.value })}
                  />
                  <TextInput
                    label="Фамилия"
                    value={form.lastName}
                    onChange={(event) => setForm({ ...form, lastName: event.currentTarget.value })}
                  />
                </SimpleGrid>
                <Group grow>
                  <Button onClick={book} loading={submitting} size="md">
                    Записаться
                  </Button>
                  <Button variant="subtle" color="gray" size="sm" onClick={closeBookingModal}>
                    Отменить
                  </Button>
                </Group>
              </>
            )}
          </Stack>
        )}
      </Modal>
    </main>
  );
}
