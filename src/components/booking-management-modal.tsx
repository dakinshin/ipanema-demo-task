'use client';

import { useEffect, useState } from 'react';
import {
  Button,
  Group,
  Modal,
  Paper,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { DateInput, type DateStringValue } from '@mantine/dates';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { IconCalendarEvent, IconTrash } from '@tabler/icons-react';
import { realmFetch } from '@/lib/client-api';
import { formatDate, formatTime } from '@/lib/format';

export type ManagedBooking = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  status: 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';
};

export type ManagedSlot = {
  id: string;
  startsAt: string;
  format: 'INDIVIDUAL' | 'GROUP';
  capacity: number;
  bookedCount: number;
  note: string | null;
  bookings: ManagedBooking[];
};

type Props = {
  opened: boolean;
  onClose: () => void;
  title?: string;
  timezone: string;
  slots: ManagedSlot[];
  initialSlotId?: string | null;
  onChanged?: () => Promise<void> | void;
};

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

export function BookingManagementModal({
  opened,
  onClose,
  title = 'Управление записями',
  timezone,
  slots,
  initialSlotId,
  onChanged,
}: Props) {
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [currentSlots, setCurrentSlots] = useState(slots);
  const targetKey = `${initialSlotId ?? ''}:${slots.map((slot) => slot.id).join(',')}`;

  useEffect(() => {
    if (!opened) return;
    setCurrentSlots(slots);
    const initial = initialSlotId ?? (slots.length === 1 ? slots[0]?.id : null);
    setSelectedSlotId(initial ?? null);
    setSelectedDate(initial ? dateInTimezone(slots.find((slot) => slot.id === initial)?.startsAt ?? '', timezone) : null);
    // Reinitialize only when the selected target changes, not on parent data refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, targetKey]);

  const selectedSlot = currentSlots.find((slot) => slot.id === selectedSlotId) ?? null;
  const availableDates = new Set(currentSlots.map((slot) => dateInTimezone(slot.startsAt, timezone)));

  const selectDate = (value: string | null) => {
    setSelectedDate(value);
    const slot = value ? currentSlots.find((item) => dateInTimezone(item.startsAt, timezone) === value) : null;
    setSelectedSlotId(slot?.id ?? null);
  };

  const confirmCancel = (booking: ManagedBooking) => {
    if (!selectedSlot) return;
    modals.openConfirmModal({
      title: 'Отменить запись?',
      centered: true,
      children: (
        <Text size="sm">
          Отменить запись {booking.firstName} {booking.lastName} на {formatDate(selectedSlot.startsAt)},
          {' '}{formatTime(selectedSlot.startsAt)}? Место станет доступным для других клиентов.
        </Text>
      ),
      labels: { confirm: 'Отменить запись', cancel: 'Назад' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await realmFetch('BUSINESS', `/api/business/bookings/${booking.id}/cancel`, { method: 'POST' });
          setCurrentSlots((current) => current.map((slot) => (
            slot.id === selectedSlot.id
              ? {
                  ...slot,
                  bookedCount: Math.max(0, slot.bookedCount - 1),
                  bookings: slot.bookings.filter((item) => item.id !== booking.id),
                }
              : slot
          )));
          notifications.show({ title: 'Запись отменена', message: 'Место освобождено', color: 'green' });
          await onChanged?.();
        } catch (error) {
          notifications.show({ title: 'Не удалось отменить запись', message: String(error), color: 'red' });
        }
      },
    });
  };

  return (
    <Modal opened={opened} onClose={onClose} title={title} centered size="lg">
      {currentSlots.length > 1 && !selectedSlot ? (
        <Stack>
          <Text size="sm" c="dimmed">
            Это занятие повторяется. Сначала выберите конкретный день, чтобы посмотреть записавшихся.
          </Text>
          <DateInput
            label="День занятия"
            placeholder="Выберите дату"
            valueFormat="DD.MM.YYYY"
            value={selectedDate}
            onChange={selectDate}
            excludeDate={(date: DateStringValue) => !availableDates.has(String(date).slice(0, 10))}
            leftSection={<IconCalendarEvent size={16} />}
          />
        </Stack>
      ) : selectedSlot ? (
        <Stack>
          <Paper withBorder p="md" radius="md" bg="gray.0">
            <Group justify="space-between" align="flex-start">
              <div>
                <Title order={3} size="h4">{formatDate(selectedSlot.startsAt)}</Title>
                <Text size="sm" c="dimmed">
                  {formatTime(selectedSlot.startsAt)} · {selectedSlot.format === 'GROUP' ? 'Групповое' : 'Индивидуальное'}
                  {' '}· {selectedSlot.bookedCount}/{selectedSlot.capacity}
                </Text>
                {selectedSlot.note && <Text size="sm" mt={4}>{selectedSlot.note}</Text>}
              </div>
              {currentSlots.length > 1 && (
                <Button size="compact-sm" variant="subtle" onClick={() => {
                  setSelectedSlotId(null);
                  setSelectedDate(null);
                }}>
                  Изменить день
                </Button>
              )}
            </Group>
          </Paper>

          {selectedSlot.bookings.length ? (
            <Table.ScrollContainer minWidth={520}>
              <Table striped highlightOnHover verticalSpacing="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Клиент</Table.Th>
                    <Table.Th>Телефон</Table.Th>
                    <Table.Th ta="right">Действие</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {selectedSlot.bookings.map((booking) => (
                    <Table.Tr key={booking.id}>
                      <Table.Td>
                        <Text fw={600}>{booking.firstName} {booking.lastName}</Text>
                      </Table.Td>
                      <Table.Td>{booking.phone}</Table.Td>
                      <Table.Td ta="right">
                        <Button
                          size="compact-sm"
                          color="red"
                          variant="subtle"
                          leftSection={<IconTrash size={14} />}
                          disabled={booking.status !== 'CONFIRMED'}
                          onClick={() => confirmCancel(booking)}
                        >
                          Отменить
                        </Button>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          ) : (
            <Text size="sm" c="dimmed">На этот день записей нет.</Text>
          )}
        </Stack>
      ) : (
        <Text size="sm" c="dimmed">Нет доступных дней для управления записями.</Text>
      )}
    </Modal>
  );
}
