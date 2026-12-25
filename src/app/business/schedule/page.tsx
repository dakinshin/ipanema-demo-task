'use client';

import { useEffect, useState } from 'react';
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Modal,
  NumberInput,
  Pagination,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { DateInput, TimeInput } from '@mantine/dates';
import { useForm } from '@mantine/form';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import {
  IconCalendarPlus,
  IconCopy,
  IconEdit,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import type { DateClickArg } from '@fullcalendar/interaction';
import type { EventClickArg } from '@fullcalendar/core';
import ruLocale from '@fullcalendar/core/locales/ru';
import tippy from 'tippy.js';
import 'tippy.js/dist/tippy.css';
import 'tippy.js/themes/light-border.css';
import { PageHeading, RealmShell } from '@/components/realm-shell';
import { TippyTooltip } from '@/components/tippy-tooltip';
import { BookingManagementModal, type ManagedSlot } from '@/components/booking-management-modal';
import { realmFetch } from '@/lib/client-api';
import { formatDate } from '@/lib/format';
import { sessionPastelColor } from '@/lib/pastel';
import calendarStyles from './schedule-calendar.module.css';
import modalStyles from './schedule-modal.module.css';

type BookingFormat = 'INDIVIDUAL' | 'GROUP';

type Template = {
  id: string;
  weekday: number;
  startTime: string;
  validFrom: string;
  validTo: string;
  format: BookingFormat;
  capacity: number;
  note: string | null;
};

type SessionGroup = {
  id: string;
  mode: 'SINGLE' | 'FLEXIBLE';
  format: BookingFormat;
  capacity: number;
  startsAt: string;
  entries: Array<{ date: string; startTime: string }>;
  note: string | null;
};

type Slot = {
  id: string;
  startsAt: string;
  endsAt: string;
  format: BookingFormat;
  capacity: number;
  bookedCount: number;
  available: boolean;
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
};

type ScheduleDay = {
  id: string;
  date: string;
  status: 'WORKING' | 'DAY_OFF';
  note: string | null;
  slots: Slot[];
};

type ScheduleData = {
  business: { name: string; timezone: string };
  templates: Template[];
  sessionGroups: SessionGroup[];
  days: ScheduleDay[];
};

type SessionMode = 'RECURRING' | 'SINGLE' | 'FLEXIBLE';
type MultiDayEntry = { date: string; startTime: string };
type ScheduledSlot = Slot & { date: string };
type EditingSession =
  | { type: 'template'; template: Template }
  | { type: 'group'; group: SessionGroup }
  | { type: 'slot'; slot: Slot; date: string };

type SessionListRow = {
  id: string;
  kind: 'template' | 'group';
  startDate: string;
  startTime: string;
  format: BookingFormat;
  capacity: number;
  bookedCount: number;
  typeLabel: string;
  details: string;
  template?: Template;
  group?: SessionGroup;
};

const weekdays = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];

function toDateInput(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return toDateInput(value);
}

function timeInTimezone(value: string, timezone: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: timezone,
  }).format(new Date(value));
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

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function eventTooltipHtml(data: {
  title: string;
  note: string | null;
  formatLabel: string;
  bookedCount: number;
  capacity: number;
  color: string;
  bookedClients: Array<{ firstName: string; lastName: string }>;
  manageHref: string;
}) {
  const bookingLine =
    data.formatLabel === 'Индивидуальное'
      ? data.bookedCount > 0 && data.bookedClients[0]
        ? `Запись: ${data.bookedClients[0].firstName} ${data.bookedClients[0].lastName}`
        : 'Свободно'
      : `Занято ${data.bookedCount} из ${data.capacity}`;

  const noteLine = data.note
    ? `<div style="margin-top:5px;color:#f1f3f5;">${escapeHtml(data.note)}</div>`
    : '';

  return `
    <div style="display:flex;align-items:center;gap:8px;font-weight:700;">
      <span style="display:inline-block;width:11px;height:11px;border-radius:999px;background:${data.color};border:1px solid rgba(255,255,255,.55);"></span>
      <span>${escapeHtml(data.title)}</span>
    </div>
    <div style="margin-top:5px;color:#e9ecef;">${escapeHtml(data.formatLabel)}</div>
    ${noteLine}
    <div style="margin-top:5px;color:#dee2e6;">${escapeHtml(bookingLine)}</div>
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

export default function BusinessSchedulePage() {
  const [data, setData] = useState<ScheduleData | null>(null);
  const [modalOpened, setModalOpened] = useState(false);
  const [mode, setMode] = useState<SessionMode>('SINGLE');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<EditingSession | null>(null);
  const [managing, setManaging] = useState<{
    slots: ScheduledSlot[];
    initialSlotId: string | null;
    title: string;
  } | null>(null);
  const [entries, setEntries] = useState<MultiDayEntry[]>([]);
  const [today, setToday] = useState<Date | null>(null);
  const [listFilters, setListFilters] = useState({ startDate: '', type: null as string | null, format: null as string | null });
  const [listPage, setListPage] = useState(1);
  const form = useForm({
    initialValues: {
      weekday: '1',
      startDate: '',
      endDate: '',
      date: '',
      startTime: '10:00',
      note: '',
      format: 'INDIVIDUAL' as BookingFormat,
      capacity: 1,
    },
  });

  const load = async () => {
    try {
      setData(await realmFetch<ScheduleData>('BUSINESS', '/api/business/schedule'));
    } catch (error) {
      notifications.show({ title: 'Ошибка', message: String(error), color: 'red' });
    }
  };

  useEffect(() => {
    setToday(new Date());
    void load();
  }, []);

  const resetToAddDefaults = (date = '', startTime = '10:00') => {
    const currentDate = toDateInput(new Date());
    form.setValues({
      weekday: '1',
      startDate: currentDate,
      endDate: addDays(currentDate, 30),
      date,
      startTime,
      note: '',
      format: 'INDIVIDUAL',
      capacity: 1,
    });
    setMode('SINGLE');
    setEntries([{ date: '', startTime }]);
  };

  const openAddModal = (date = '', startTime = '10:00') => {
    setEditing(null);
    resetToAddDefaults(date, startTime);
    setModalOpened(true);
  };

  const openEditTemplate = (template: Template) => {
    setEditing({ type: 'template', template });
    setMode('RECURRING');
    form.setValues({
      weekday: String(template.weekday),
      startDate: template.validFrom.slice(0, 10),
      endDate: template.validTo.slice(0, 10),
      date: '',
      startTime: template.startTime,
      note: template.note ?? '',
      format: template.format,
      capacity: template.capacity,
    });
    setEntries([]);
    setModalOpened(true);
  };

  const openEditGroup = (group: SessionGroup) => {
    const groupEntries = group.entries as MultiDayEntry[];
    const firstEntry = groupEntries[0];
    setEditing({ type: 'group', group });
    setMode(group.mode);
    form.setValues({
      weekday: '1',
      startDate: firstEntry?.date ?? '',
      endDate: firstEntry?.date ?? '',
      date: firstEntry?.date ?? '',
      startTime: firstEntry?.startTime ?? '10:00',
      note: group.note ?? '',
      format: group.format,
      capacity: group.capacity,
    });
    setEntries(groupEntries);
    setModalOpened(true);
  };

  const openEditSlot = (slot: Slot, date: string) => {
    if (!data) return;
    if (slot.templateId) {
      const template = data.templates.find((item) => item.id === slot.templateId);
      if (template) {
        openEditTemplate(template);
        return;
      }
    }
    if (slot.sessionGroupId) {
      const group = data.sessionGroups.find((item) => item.id === slot.sessionGroupId);
      if (group) {
        openEditGroup(group);
        return;
      }
    }
    setEditing({ type: 'slot', slot, date });
    setMode('SINGLE');
    form.setValues({
      weekday: '1',
      startDate: date,
      endDate: date,
      date,
      startTime: timeInTimezone(slot.startsAt, data.business.timezone),
      note: slot.note ?? '',
      format: slot.format,
      capacity: slot.capacity,
    });
    setEntries([]);
    setModalOpened(true);
  };

  const allSlots = data
    ? data.days.flatMap((day) => day.slots.map((slot) => ({ ...slot, date: day.date })))
    : [];

  const openManageSlot = (slot: ScheduledSlot) => {
    const slots = slot.templateId
      ? allSlots.filter((item) => item.templateId === slot.templateId)
      : slot.sessionGroupId
        ? allSlots.filter((item) => item.sessionGroupId === slot.sessionGroupId)
        : [slot];
    setManaging({
      slots,
      initialSlotId: slot.id,
      title: slot.note || 'Управление записями',
    });
  };

  const openManageRow = (row: SessionListRow) => {
    const slots = row.template
      ? allSlots.filter((slot) => slot.templateId === row.template?.id)
      : row.group
        ? allSlots.filter((slot) => slot.sessionGroupId === row.group?.id)
        : [];
    setManaging({
      slots,
      initialSlotId: slots.length === 1 ? slots[0].id : null,
      title: row.template?.note || row.group?.note || 'Управление записями',
    });
  };

  useEffect(() => {
    if (!data || managing) return;
    const slotId = new URLSearchParams(window.location.search).get('manageSlot');
    if (!slotId) return;
    const slot = allSlots.find((item) => item.id === slotId);
    if (!slot) return;
    openManageSlot(slot);
    const url = new URL(window.location.href);
    url.searchParams.delete('manageSlot');
    window.history.replaceState({}, '', url);
    // The effect only reacts to freshly loaded schedule data from a manage link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const changeMode = (value: SessionMode) => {
    setMode(value);
    if (value === 'FLEXIBLE' && entries.length === 0) {
      setEntries([{ date: '', startTime: form.values.startTime || '10:00' }]);
    }
  };

  const addDay = () => {
    setEntries((current) => [
      ...current,
      {
        date: '',
        startTime: current.at(-1)?.startTime ?? form.values.startTime ?? '10:00',
      },
    ]);
  };

  const updateEntry = (index: number, patch: Partial<MultiDayEntry>) => {
    setEntries((current) =>
      current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, ...patch } : entry)),
    );
  };

  const removeEntry = (index: number) => {
    setEntries((current) => current.filter((_, entryIndex) => entryIndex !== index));
  };

  const copyPreviousTime = (index: number) => {
    if (index === 0) return;
    updateEntry(index, { startTime: entries[index - 1].startTime });
  };

  const saveSession = form.onSubmit(async (values) => {
    setSaving(true);
    try {
      if (editing?.type === 'template') {
        await realmFetch('BUSINESS', `/api/business/templates/${editing.template.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            mode: 'RECURRING',
            weekday: Number(values.weekday),
            startDate: values.startDate,
            endDate: values.endDate,
            startTime: values.startTime,
            note: values.note,
            format: values.format,
            capacity: values.format === 'GROUP' ? values.capacity : 1,
          }),
        });
      } else if (editing?.type === 'group') {
        const groupEntries =
          editing.group.mode === 'SINGLE'
            ? [{ date: values.date, startTime: values.startTime }]
            : entries;
        await realmFetch('BUSINESS', `/api/business/session-groups/${editing.group.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            entries: groupEntries,
            note: values.note,
            format: values.format,
            capacity: values.format === 'GROUP' ? values.capacity : 1,
          }),
        });
      } else if (editing?.type === 'slot') {
        await realmFetch('BUSINESS', `/api/business/slots/${editing.slot.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            date: values.date,
            startTime: values.startTime,
            note: values.note,
            format: values.format,
            capacity: values.format === 'GROUP' ? values.capacity : 1,
          }),
        });
      } else {
        const todayString = toDateInput(new Date());
        const datesToValidate =
          mode === 'RECURRING'
            ? [values.startDate, values.endDate]
            : mode === 'SINGLE'
              ? [values.date]
              : entries.map((entry) => entry.date);

        if (datesToValidate.some((date) => !date)) {
          throw new Error('Укажите все даты занятий');
        }
        if (datesToValidate.some((date) => date < todayString)) {
          throw new Error('Нельзя создавать занятия в прошлом');
        }
        if (mode === 'RECURRING' && values.startDate > values.endDate) {
          throw new Error('Дата окончания серии не может быть раньше даты начала');
        }
        if (mode === 'FLEXIBLE' && entries.length === 0) {
          throw new Error('Добавьте хотя бы один день');
        }

        const payload =
          mode === 'RECURRING'
            ? {
                mode,
                weekday: Number(values.weekday),
                startDate: values.startDate,
                endDate: values.endDate,
                startTime: values.startTime,
                note: values.note,
                format: values.format,
                capacity: values.format === 'GROUP' ? values.capacity : 1,
              }
            : mode === 'SINGLE'
              ? {
                  mode,
                  date: values.date,
                  startTime: values.startTime,
                  note: values.note,
                  format: values.format,
                  capacity: values.format === 'GROUP' ? values.capacity : 1,
                }
              : {
                  mode,
                  entries,
                  note: values.note,
                  format: values.format,
                  capacity: values.format === 'GROUP' ? values.capacity : 1,
                };

        await realmFetch('BUSINESS', '/api/business/sessions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      notifications.show({
        title: editing ? 'Занятие изменено' : 'Занятие добавлено',
        message: 'Расписание обновлено',
        color: 'green',
      });
      setModalOpened(false);
      setEditing(null);
      await load();
    } catch (error) {
      notifications.show({
        title: editing ? 'Не удалось изменить занятие' : 'Не удалось добавить занятие',
        message: String(error),
        color: 'red',
      });
    } finally {
      setSaving(false);
    }
  });

  const confirmDelete = () => {
    if (!editing) return;
    const label = editing.type === 'template' ? 'регулярную серию' : 'занятие';
    modals.openConfirmModal({
      title: 'Удалить занятие?',
      centered: true,
      overlayProps: { backgroundOpacity: 0.28, blur: 3 },
      styles: {
        content: {
          background: 'linear-gradient(145deg, #fff5f5 0%, #ffe3e3 55%, #fff0f6 100%)',
          border: '1px solid #ffc9c9',
        },
        header: { background: 'transparent' },
        title: { color: '#c92a2a', fontWeight: 800 },
      },
      children: (
        <Text size="sm">
          Вы действительно хотите удалить {label}? Это действие нельзя отменить.
        </Text>
      ),
      labels: { confirm: 'Удалить', cancel: 'Отмена' },
      confirmProps: { color: 'red', radius: 'xl' },
      cancelProps: { variant: 'light', radius: 'xl' },
      onConfirm: async () => {
        try {
          if (editing.type === 'template') {
            await realmFetch('BUSINESS', `/api/business/templates/${editing.template.id}`, {
              method: 'DELETE',
            });
          } else if (editing.type === 'group') {
            await realmFetch('BUSINESS', `/api/business/session-groups/${editing.group.id}`, {
              method: 'DELETE',
            });
          } else {
            await realmFetch('BUSINESS', `/api/business/slots/${editing.slot.id}`, {
              method: 'DELETE',
            });
          }
          notifications.show({ title: 'Занятие удалено', message: 'Расписание обновлено', color: 'green' });
          setModalOpened(false);
          setEditing(null);
          await load();
        } catch (error) {
          notifications.show({ title: 'Не удалось удалить занятие', message: String(error), color: 'red' });
        }
      },
    });
  };

  const confirmDeleteRow = (row: SessionListRow) => {
    modals.openConfirmModal({
      title: 'Удалить занятие?',
      centered: true,
      overlayProps: { backgroundOpacity: 0.28, blur: 3 },
      styles: {
        content: {
          background: 'linear-gradient(145deg, #fff5f5 0%, #ffe3e3 55%, #fff0f6 100%)',
          border: '1px solid #ffc9c9',
        },
        header: { background: 'transparent' },
        title: { color: '#c92a2a', fontWeight: 800 },
      },
      children: (
        <Text size="sm">
          Удалить {row.typeLabel.toLowerCase()} «{row.details}»? Это действие нельзя отменить.
        </Text>
      ),
      labels: { confirm: 'Удалить', cancel: 'Отмена' },
      confirmProps: { color: 'red', radius: 'xl' },
      cancelProps: { variant: 'light', radius: 'xl' },
      onConfirm: async () => {
        try {
          if (row.template) {
            await realmFetch('BUSINESS', `/api/business/templates/${row.template.id}`, { method: 'DELETE' });
          } else if (row.group) {
            await realmFetch('BUSINESS', `/api/business/session-groups/${row.group.id}`, { method: 'DELETE' });
          }
          notifications.show({ title: 'Занятие удалено', message: 'Расписание обновлено', color: 'green' });
          await load();
        } catch (error) {
          notifications.show({ title: 'Не удалось удалить занятие', message: String(error), color: 'red' });
        }
      },
    });
  };

  const sessionRows: SessionListRow[] = data
    ? [
        ...data.templates.map((template) => ({
          id: `template-${template.id}`,
          kind: 'template' as const,
          startDate: template.validFrom.slice(0, 10),
          startTime: template.startTime,
          format: template.format,
          capacity: template.capacity,
          bookedCount: allSlots
            .filter((slot) => slot.templateId === template.id)
            .reduce((sum, slot) => sum + slot.bookedCount, 0),
          typeLabel: 'Повторяющееся',
          details: `${weekdays[template.weekday]}, до ${formatDate(template.validTo)}`,
          template,
        })),
        ...data.sessionGroups.map((group) => ({
          id: `group-${group.id}`,
          kind: 'group' as const,
          startDate: dateInTimezone(group.startsAt, data.business.timezone),
          startTime: timeInTimezone(group.startsAt, data.business.timezone),
          format: group.format,
          capacity: group.capacity,
          bookedCount: allSlots
            .filter((slot) => slot.sessionGroupId === group.id)
            .reduce((sum, slot) => sum + slot.bookedCount, 0),
          typeLabel: group.mode === 'SINGLE' ? 'Однодневное' : 'Многодневное',
          details: group.mode === 'SINGLE' ? '1 день' : `${group.entries.length} дней`,
          group,
        })),
      ].sort((left, right) =>
        `${left.startDate}T${left.startTime}`.localeCompare(`${right.startDate}T${right.startTime}`),
      )
    : [];

  const editingBookedCount = editing
    ? editing.type === 'slot'
      ? editing.slot.bookedCount
      : Math.max(
          0,
          ...(data?.days
            .flatMap((day) => day.slots)
            .filter((slot) =>
              editing.type === 'template'
                ? slot.templateId === editing.template.id
                : slot.sessionGroupId === editing.group.id,
            )
            .map((slot) => slot.bookedCount) ?? [0]),
        )
    : 0;
  const editingHasBookings = editingBookedCount > 0;

  const filteredSessionRows = sessionRows.filter((row) => {
    if (listFilters.startDate && row.startDate !== listFilters.startDate) return false;
    if (listFilters.type && row.typeLabel !== listFilters.type) return false;
    if (listFilters.format && row.format !== listFilters.format) return false;
    return true;
  });

  const sessionTypeOptions = [...new Set(sessionRows.map((row) => row.typeLabel))].map((value) => ({
    value,
    label: value,
  }));

  const listPageSize = 10;
  const listTotalPages = Math.max(1, Math.ceil(filteredSessionRows.length / listPageSize));
  const listSafePage = Math.min(listPage, listTotalPages);
  const paginatedSessionRows = filteredSessionRows.slice(
    (listSafePage - 1) * listPageSize,
    listSafePage * listPageSize,
  );

  const handleDateClick = (info: DateClickArg) => {
    const date = info.dateStr.slice(0, 10);
    const timePart = info.dateStr.includes('T') ? info.dateStr.split('T')[1]?.slice(0, 5) : null;
    openAddModal(date, timePart || '10:00');
  };

  const handleEventClick = (info: EventClickArg) => {
    info.jsEvent.preventDefault();
    const slot = allSlots.find((item) => item.id === info.event.id);
    if (slot) openEditSlot(slot, slot.date);
  };

  const editingLabel = editing
    ? editing.type === 'template'
      ? 'Повторяющееся'
      : editing.type === 'group' && editing.group.mode === 'FLEXIBLE'
        ? 'Многодневные занятия'
        : 'Однодневное занятие'
    : null;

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
            title="Расписание"
            description={`Часовой пояс ${data.business.timezone}. Каждая сессия длится 60 минут.`}
            action={
              <Button leftSection={<IconCalendarPlus size={16} />} onClick={() => openAddModal()}>
                Добавить занятие
              </Button>
            }
          />

          <Card radius="lg" padding="md" className={calendarStyles.calendar}>
            <FullCalendar
              plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
              initialView="dayGridMonth"
              locale={ruLocale}
              timeZone={data.business.timezone}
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
              slotMinTime="07:00:00"
              slotMaxTime="22:00:00"
              nowIndicator
              dayMaxEvents={3}
              events={allSlots.map((slot) => {
                const code =
                  slot.format === 'GROUP'
                    ? `Г-${slot.bookedCount}/${slot.capacity}`
                    : 'И';
                const time = timeInTimezone(slot.startsAt, data.business.timezone);
                const formatLabel = slot.format === 'GROUP' ? 'Групповое' : 'Индивидуальное';
                const pastelColor = sessionPastelColor(
                  slot.templateId
                    ? `template:${slot.templateId}`
                    : slot.sessionGroupId
                      ? `group:${slot.sessionGroupId}`
                      : `slot:${slot.id}`,
                );
                return {
                  id: slot.id,
                  title: `${time} · ${code}${slot.note ? ` · ${slot.note}` : ''}`,
                  start: dateTimeInTimezone(slot.startsAt, data.business.timezone),
                  end: dateTimeInTimezone(slot.endsAt, data.business.timezone),
                  backgroundColor: 'transparent',
                  borderColor: 'transparent',
                  textColor: '#343a40',
                  extendedProps: {
                    date: slot.date,
                    note: slot.note,
                    formatLabel,
                    bookedCount: slot.bookedCount,
                    capacity: slot.capacity,
                    bookedClients: slot.bookedClients,
                    pastelColor,
                  },
                };
              })}
              dateClick={handleDateClick}
              eventClick={handleEventClick}
              eventContent={(info) => (
                <div
                  className={calendarStyles.eventPill}
                  style={{ backgroundColor: info.event.extendedProps.pastelColor }}
                >
                  {info.event.title}
                </div>
              )}
              eventDidMount={(info) => {
                tippy(info.el, {
                  content: eventTooltipHtml({
                    title: info.event.title,
                    note: info.event.extendedProps.note,
                    formatLabel: info.event.extendedProps.formatLabel,
                    bookedCount: info.event.extendedProps.bookedCount,
                    capacity: info.event.extendedProps.capacity,
                    bookedClients: info.event.extendedProps.bookedClients,
                    color: info.event.extendedProps.pastelColor,
                    manageHref: `/business/schedule?manageSlot=${info.event.id}`,
                  }),
                  theme: 'ipanema-dark',
                  appendTo: () => document.body,
                  zIndex: 100000,
                  animation: 'shift-away',
                  delay: [200, 0],
                  placement: 'top-start',
                  maxWidth: 340,
                  arrow: true,
                  allowHTML: true,
                  interactive: true,
                });
              }}
            />
          </Card>

          <Card radius="lg" padding="xl">
            <Group justify="space-between" align="center" mb="lg">
              <Title order={2} size="h3">Все занятия</Title>
              <Button leftSection={<IconCalendarPlus size={16} />} onClick={() => openAddModal()}>
                Добавить занятие
              </Button>
            </Group>
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} mb="lg">
              <DateInput
                label="Начало"
                placeholder="Выберите дату"
                valueFormat="DD.MM.YYYY"
                clearable
                value={listFilters.startDate || null}
                onChange={(value) => { setListFilters({ ...listFilters, startDate: value ?? '' }); setListPage(1); }}
              />
              <Select
                label="Тип"
                placeholder="Все типы"
                data={sessionTypeOptions}
                clearable
                value={listFilters.type}
                onChange={(value) => { setListFilters({ ...listFilters, type: value }); setListPage(1); }}
              />
              <Select
                label="Формат"
                placeholder="Все форматы"
                data={[
                  { value: 'INDIVIDUAL', label: 'Индивидуальный' },
                  { value: 'GROUP', label: 'Групповой' },
                ]}
                clearable
                value={listFilters.format}
                onChange={(value) => { setListFilters({ ...listFilters, format: value }); setListPage(1); }}
              />
              <Group align="flex-end">
                <Button
                  variant="subtle"
                  color="gray"
                  onClick={() => { setListFilters({ startDate: '', type: null, format: null }); setListPage(1); }}
                >
                  Сбросить
                </Button>
              </Group>
            </SimpleGrid>
            <Table.ScrollContainer minWidth={980}>
              <Table striped highlightOnHover verticalSpacing="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Начало</Table.Th>
                    <Table.Th>Тип</Table.Th>
                    <Table.Th>Формат</Table.Th>
                    <Table.Th>Детали</Table.Th>
                    <Table.Th>Записались</Table.Th>
                    <Table.Th ta="right">Действия</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {paginatedSessionRows.map((row) => (
                    <Table.Tr
                      key={row.id}
                      onClick={() => openManageRow(row)}
                      style={{ cursor: 'pointer' }}
                    >
                      <Table.Td>
                        <Text fw={700}>{formatDate(`${row.startDate}T00:00:00`)}</Text>
                        <Text size="sm" c="dimmed">{row.startTime}</Text>
                      </Table.Td>
                      <Table.Td><Badge variant="light">{row.typeLabel}</Badge></Table.Td>
                      <Table.Td>
                        <Text size="sm">
                          {row.format === 'GROUP' ? `Групповой · ${row.capacity} мест` : 'Индивидуальный'}
                        </Text>
                      </Table.Td>
                      <Table.Td><Text size="sm" c="dimmed">{row.details}</Text></Table.Td>
                      <Table.Td><Text fw={600}>{row.bookedCount}</Text></Table.Td>
                      <Table.Td ta="right">
                        <Group gap={4} justify="flex-end" wrap="nowrap">
                          <Button
                            size="compact-sm"
                            variant="subtle"
                            leftSection={<IconEdit size={14} />}
                            onClick={(event) => {
                              event.stopPropagation();
                              if (row.template) openEditTemplate(row.template);
                              if (row.group) openEditGroup(row.group);
                            }}
                          >
                            Изменить
                          </Button>
                          <Button
                            size="compact-sm"
                            variant="subtle"
                            color="red"
                            leftSection={<IconTrash size={14} />}
                            onClick={(event) => { event.stopPropagation(); confirmDeleteRow(row); }}
                          >
                            Удалить
                          </Button>
                        </Group>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
            <Group justify="space-between" mt="lg">
              <Text size="sm" c="dimmed">Всего занятий: {filteredSessionRows.length}</Text>
              <Pagination value={listSafePage} onChange={setListPage} total={listTotalPages} />
            </Group>
            {filteredSessionRows.length === 0 && <Text c="dimmed" mt="md">Занятий по выбранным фильтрам нет.</Text>}
          </Card>
        </>
      )}

      <Modal
        opened={modalOpened}
        onClose={() => setModalOpened(false)}
        title={editing ? 'Редактировать занятие' : 'Добавить занятие'}
        size="lg"
        centered
        overlayProps={{ backgroundOpacity: 0.32, blur: 3 }}
        classNames={{
          content: modalStyles.content,
          header: modalStyles.header,
          title: modalStyles.title,
          body: modalStyles.body,
        }}
      >
        <form onSubmit={saveSession} className={modalStyles.form}>
          <div className={modalStyles.scrollBody}>
            <Stack>
            {!editing && (
              <SegmentedControl
                value={mode}
                onChange={(value) => changeMode(value as SessionMode)}
                data={[
                  { label: 'Однодневное занятие', value: 'SINGLE' },
                  { label: 'Повторяющееся', value: 'RECURRING' },
                  { label: 'Многодневные занятия', value: 'FLEXIBLE' },
                ]}
                fullWidth
              />
            )}

            {editing && (
              <Stack gap={6}>
                <Badge variant="light" size="lg" w="fit-content">{editingLabel}</Badge>
                {editingHasBookings && (
                  <Text size="sm" c="orange.7">
                    На занятие уже есть записи. Можно изменить примечание и количество мест,
                    но не дату, время или формат.
                  </Text>
                )}
              </Stack>
            )}

            {mode === 'RECURRING' && (
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <Select
                  label="День недели"
                  data={weekdays.map((label, value) => ({ label, value: String(value) }))}
                  disabled={editingHasBookings}
                  {...form.getInputProps('weekday')}
                />
                <TimeInput label="Время начала" disabled={editingHasBookings} {...form.getInputProps('startTime')} />
                <DateInput
                  label="Начало серии"
                  valueFormat="DD.MM.YYYY"
                  minDate={editing ? undefined : today ?? undefined}
                  disabled={editingHasBookings}
                  {...form.getInputProps('startDate')}
                />
                <DateInput
                  label="Окончание серии"
                  valueFormat="DD.MM.YYYY"
                  minDate={editing ? undefined : today ?? undefined}
                  disabled={editingHasBookings}
                  {...form.getInputProps('endDate')}
                />
              </SimpleGrid>
            )}

            {mode === 'SINGLE' && (
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <DateInput
                  label="Дата"
                  valueFormat="DD.MM.YYYY"
                  minDate={editing ? undefined : today ?? undefined}
                  disabled={editingHasBookings}
                  {...form.getInputProps('date')}
                />
                <TimeInput label="Время начала" disabled={editingHasBookings} {...form.getInputProps('startTime')} />
              </SimpleGrid>
            )}

            {mode === 'FLEXIBLE' && (
              <Stack>
                <Table withTableBorder verticalSpacing="sm">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Дата</Table.Th>
                      <Table.Th>Время</Table.Th>
                      <Table.Th ta="right">Действия</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {entries.map((entry, index) => (
                      <Table.Tr key={index}>
                        <Table.Td>
                          <DateInput
                            placeholder="Выберите дату"
                            valueFormat="DD.MM.YYYY"
                            minDate={editing ? undefined : today ?? undefined}
                            disabled={editingHasBookings}
                            value={entry.date || null}
                            onChange={(value) => updateEntry(index, { date: value ?? '' })}
                          />
                        </Table.Td>
                        <Table.Td>
                          <TimeInput
                            disabled={editingHasBookings}
                            value={entry.startTime}
                            onChange={(event) => updateEntry(index, { startTime: event.currentTarget.value })}
                          />
                        </Table.Td>
                        <Table.Td>
                          <Group gap={2} justify="flex-end" wrap="nowrap">
                            <TippyTooltip content="Скопировать время предыдущего дня">
                              <ActionIcon
                                variant="subtle"
                                disabled={editingHasBookings || index === 0}
                                aria-label="Скопировать время предыдущего дня"
                                onClick={() => copyPreviousTime(index)}
                              >
                                <IconCopy size={16} />
                              </ActionIcon>
                            </TippyTooltip>
                            <TippyTooltip content="Удалить день">
                              <ActionIcon
                                variant="subtle"
                                color="red"
                                aria-label="Удалить день"
                                disabled={editingHasBookings}
                                onClick={() => removeEntry(index)}
                              >
                                <IconTrash size={16} />
                              </ActionIcon>
                            </TippyTooltip>
                          </Group>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
                <Group justify="flex-start">
                  <Button
                    type="button"
                    variant="light"
                    leftSection={<IconPlus size={16} />}
                    disabled={editingHasBookings}
                    onClick={addDay}
                  >
                    Добавить день
                  </Button>
                </Group>
              </Stack>
            )}

            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <Select
                label="Формат"
                data={[
                  { value: 'INDIVIDUAL', label: 'Индивидуальный' },
                  { value: 'GROUP', label: 'Групповой' },
                ]}
                disabled={editingHasBookings}
                {...form.getInputProps('format')}
              />
              <NumberInput
                label="Макс. участников"
                min={editingHasBookings ? editingBookedCount : 1}
                max={100}
                disabled={form.values.format !== 'GROUP'}
                description={editingHasBookings ? `Минимум: ${editingBookedCount}` : undefined}
                {...form.getInputProps('capacity')}
              />
            </SimpleGrid>

            <TextInput
              label="Примечание"
              description="Необязательно"
              placeholder="Например: консультация или практика"
              maxLength={500}
              {...form.getInputProps('note')}
            />

            </Stack>
          </div>
          <div className={modalStyles.footer}>
            <Group justify={editing ? 'space-between' : 'flex-end'}>
              {editing ? (
                <Button type="button" color="red" variant="light" leftSection={<IconTrash size={16} />} onClick={confirmDelete}>
                  Удалить
                </Button>
              ) : <span />}
              <Group gap="sm">
                <Button type="button" variant="default" onClick={() => setModalOpened(false)}>Отмена</Button>
                <Button type="submit" loading={saving} leftSection={editing ? <IconEdit size={16} /> : <IconPlus size={16} />}>
                  {editing ? 'Сохранить' : 'Добавить'}
                </Button>
              </Group>
            </Group>
          </div>
        </form>
      </Modal>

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
