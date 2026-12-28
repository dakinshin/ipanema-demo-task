'use client';

import { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Group,
  Loader,
  MultiSelect,
  Pagination,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { IconFilterOff, IconSearch, IconX } from '@tabler/icons-react';
import { PageHeading, RealmShell } from '@/components/realm-shell';
import { realmFetch } from '@/lib/client-api';
import { bookingStatusColors, bookingStatusLabel, bookingStatusOptions } from '@/lib/booking-status';
import { formatDateTime, formatDateTimeShort } from '@/lib/format';

type Booking = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  status: string;
  createdAt: string;
  startsAt: string;
  format: 'INDIVIDUAL' | 'GROUP';
  capacity: number;
  bookedCount: number;
  sessionKey: string;
  sessionLabel: string;
};

type BookingsResponse = {
  bookings: Booking[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  sessionOptions: Array<{ value: string; label: string }>;
};

type Filters = {
  dateFrom: string;
  dateTo: string;
  weekdays: string[];
  sessionKey: string | null;
  client: string;
  phone: string;
  status: string | null;
};

const emptyFilters: Filters = {
  dateFrom: '',
  dateTo: '',
  weekdays: [],
  sessionKey: null,
  client: '',
  phone: '',
  status: null,
};

const weekdayOptions = [
  { value: '1', label: 'Понедельник' },
  { value: '2', label: 'Вторник' },
  { value: '3', label: 'Среда' },
  { value: '4', label: 'Четверг' },
  { value: '5', label: 'Пятница' },
  { value: '6', label: 'Суббота' },
  { value: '0', label: 'Воскресенье' },
];

export default function BusinessBookingsPage() {
  const [draft, setDraft] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<BookingsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: '10',
      });
      if (applied.dateFrom) params.set('dateFrom', applied.dateFrom);
      if (applied.dateTo) params.set('dateTo', applied.dateTo);
      if (applied.weekdays.length) params.set('weekdays', applied.weekdays.join(','));
      if (applied.sessionKey) params.set('sessionKey', applied.sessionKey);
      if (applied.client.trim()) params.set('client', applied.client.trim());
      if (applied.phone.trim()) params.set('phone', applied.phone.trim());
      if (applied.status) params.set('status', applied.status);

      setData(await realmFetch<BookingsResponse>('BUSINESS', `/api/business/bookings?${params}`));
    } catch (error) {
      notifications.show({ title: 'Не удалось загрузить записи', message: String(error), color: 'red' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied, page]);

  const applyFilters = () => {
    setPage(1);
    setApplied({ ...draft, weekdays: [...draft.weekdays] });
  };

  const resetFilters = () => {
    setDraft(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
  };

  const handleFilterKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      applyFilters();
    }
  };

  const cancelBooking = (booking: Booking) => {
    modals.openConfirmModal({
      title: 'Отменить запись?',
      centered: true,
      children: (
        <Text size="sm">
          Отменить запись клиента {booking.firstName} {booking.lastName} на {formatDateTime(booking.startsAt)}?
          Место снова станет доступным.
        </Text>
      ),
      labels: { confirm: 'Отменить запись', cancel: 'Назад' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await realmFetch('BUSINESS', `/api/business/bookings/${booking.id}/cancel`, {
            method: 'POST',
          });
          notifications.show({ title: 'Запись отменена', message: 'Место освобождено', color: 'green' });
          await load();
        } catch (error) {
          notifications.show({ title: 'Не удалось отменить запись', message: String(error), color: 'red' });
        }
      },
    });
  };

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
      <PageHeading title="Записи клиентов" description="Фильтры, статусы и управление записями бизнеса." />

      <Card radius="lg" padding="lg">
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
          <DateInput
            label="Дата с"
            valueFormat="DD.MM.YYYY"
            clearable
            value={draft.dateFrom || null}
            onChange={(value) => setDraft({ ...draft, dateFrom: value ?? '' })}
            onKeyDown={handleFilterKeyDown}
          />
          <DateInput
            label="Дата по"
            valueFormat="DD.MM.YYYY"
            clearable
            value={draft.dateTo || null}
            onChange={(value) => setDraft({ ...draft, dateTo: value ?? '' })}
            onKeyDown={handleFilterKeyDown}
          />
          <MultiSelect
            label="День недели"
            data={weekdayOptions}
            value={draft.weekdays}
            onChange={(value) => setDraft({ ...draft, weekdays: value })}
            clearable
          />
          <Select
            label="Сессия"
            data={data?.sessionOptions ?? []}
            value={draft.sessionKey}
            onChange={(value) => setDraft({ ...draft, sessionKey: value })}
            searchable
            clearable
          />
          <TextInput
            label="Имя клиента"
            placeholder="Имя или фамилия"
            value={draft.client}
            onChange={(event) => setDraft({ ...draft, client: event.currentTarget.value })}
            onKeyDown={handleFilterKeyDown}
          />
          <TextInput
            label="Телефон"
            placeholder="+7..."
            value={draft.phone}
            onChange={(event) => setDraft({ ...draft, phone: event.currentTarget.value })}
            onKeyDown={handleFilterKeyDown}
          />
          <Select
            label="Статус"
            data={bookingStatusOptions}
            value={draft.status}
            onChange={(value) => setDraft({ ...draft, status: value })}
            clearable
          />
          <Group align="flex-end" gap="sm">
            <Button leftSection={<IconSearch size={16} />} onClick={applyFilters}>
              Применить
            </Button>
            <Button variant="subtle" color="gray" leftSection={<IconFilterOff size={16} />} onClick={resetFilters}>
              Сбросить
            </Button>
          </Group>
        </SimpleGrid>
      </Card>

      <Card radius="lg" padding="lg">
        {loading || !data ? <Group justify="center" py="xl"><Loader /></Group> : (
          <Stack>
            <Table.ScrollContainer minWidth={920}>
              <Table striped highlightOnHover verticalSpacing="sm" horizontalSpacing="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th style={{ whiteSpace: 'nowrap', width: 125 }}>Дата и время</Table.Th>
                    <Table.Th style={{ whiteSpace: 'nowrap', width: 190 }}>Клиент</Table.Th>
                    <Table.Th>Занятие</Table.Th>
                    <Table.Th style={{ whiteSpace: 'nowrap', width: 105 }}>Формат</Table.Th>
                    <Table.Th style={{ whiteSpace: 'nowrap', width: 70 }}>Места</Table.Th>
                    <Table.Th style={{ whiteSpace: 'nowrap', width: 115 }}>Статус</Table.Th>
                    <Table.Th ta="right" style={{ whiteSpace: 'nowrap', width: 120 }}>Действия</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {data.bookings.map((booking) => (
                    <Table.Tr key={booking.id}>
                      <Table.Td style={{ whiteSpace: 'nowrap' }}>
                        <Text fw={600} size="sm" style={{ whiteSpace: 'nowrap' }}>
                          {formatDateTimeShort(booking.startsAt)}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Stack gap={2}>
                          <Text fw={500} lineClamp={2}>{booking.firstName} {booking.lastName}</Text>
                          <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>{booking.phone}</Text>
                        </Stack>
                      </Table.Td>
                      <Table.Td><Text size="sm" maw={230}>{booking.sessionLabel}</Text></Table.Td>
                      <Table.Td><Text size="sm">{booking.format === 'GROUP' ? 'Групповой' : 'Индивидуальный'}</Text></Table.Td>
                      <Table.Td>{booking.format === 'GROUP' ? `${booking.bookedCount}/${booking.capacity}` : '—'}</Table.Td>
                      <Table.Td style={{ whiteSpace: 'nowrap' }}>
                        <Badge size="sm" color={bookingStatusColors[booking.status] ?? 'gray'} style={{ whiteSpace: 'nowrap' }}>
                          {bookingStatusLabel(booking.status)}
                        </Badge>
                      </Table.Td>
                      <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                        {booking.status === 'CONFIRMED' ? (
                          <Button
                            size="compact-sm"
                            variant="subtle"
                            color="red"
                            w={108}
                            leftSection={<IconX size={14} />}
                            onClick={() => cancelBooking(booking)}
                          >
                            Отменить
                          </Button>
                        ) : '—'}
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>

            {data.bookings.length === 0 && <Text c="dimmed" ta="center">Записей по выбранным фильтрам нет.</Text>}

            <Group justify="space-between">
              <Text size="sm" c="dimmed">Всего записей: {data.total}</Text>
              <Pagination value={page} onChange={setPage} total={data.totalPages} />
            </Group>
          </Stack>
        )}
      </Card>
    </RealmShell>
  );
}
