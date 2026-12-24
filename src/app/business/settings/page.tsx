'use client';

import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  Group,
  Loader,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { IconDeviceFloppy, IconSettings } from '@tabler/icons-react';
import { PageHeading, RealmShell } from '@/components/realm-shell';
import { realmFetch } from '@/lib/client-api';

type SettingsData = {
  account: { firstName: string; lastName: string; phone: string };
  business: { id: string; name: string; address: string | null; timezone: string };
};

const timezones = [
  'Europe/Kaliningrad',
  'Europe/Moscow',
  'Europe/Samara',
  'Asia/Yekaterinburg',
  'Asia/Omsk',
  'Asia/Novosibirsk',
  'Asia/Krasnoyarsk',
  'Asia/Irkutsk',
  'Asia/Yakutsk',
  'Asia/Vladivostok',
  'Asia/Magadan',
  'Asia/Kamchatka',
  'Asia/Almaty',
  'Asia/Tbilisi',
  'Asia/Yerevan',
  'Europe/Berlin',
  'Europe/London',
  'America/New_York',
  'UTC',
];

export default function BusinessSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const form = useForm({
    initialValues: {
      businessName: '',
      address: '',
      firstName: '',
      lastName: '',
      timezone: 'Europe/Moscow',
    },
    validate: {
      businessName: (value) => (!value.trim() ? 'Укажите название бизнеса' : null),
      firstName: (value) => (!value.trim() ? 'Укажите имя' : null),
      lastName: (value) => (!value.trim() ? 'Укажите фамилию' : null),
    },
  });

  useEffect(() => {
    realmFetch<SettingsData>('BUSINESS', '/api/business/settings')
      .then((data) => {
        form.setValues({
          businessName: data.business.name,
          address: data.business.address ?? '',
          firstName: data.account.firstName,
          lastName: data.account.lastName,
          timezone: data.business.timezone,
        });
      })
      .catch((error) => {
        notifications.show({ title: 'Ошибка', message: String(error), color: 'red' });
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = form.onSubmit(async (values) => {
    setSaving(true);
    try {
      await realmFetch('BUSINESS', '/api/business/settings', {
        method: 'PATCH',
        body: JSON.stringify(values),
      });
      window.dispatchEvent(new Event('account-updated'));
      notifications.show({
        title: 'Настройки сохранены',
        message: 'Название бизнеса, имя и таймзона обновлены',
        color: 'green',
      });
    } catch (error) {
      notifications.show({ title: 'Не удалось сохранить настройки', message: String(error), color: 'red' });
    } finally {
      setSaving(false);
    }
  });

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
      <PageHeading
        title="Настройки"
        description="Основные данные бизнеса и владельца."
        action={<IconSettings size={24} />}
      />
      <Card radius="lg" padding="xl" maw={760}>
        {loading ? <Group justify="center" py="xl"><Loader /></Group> : (
          <form onSubmit={save}>
            <Stack>
              <Text fw={700}>Бизнес</Text>
              <TextInput
                label="Название бизнеса"
                placeholder="Студия красоты"
                {...form.getInputProps('businessName')}
              />
              <TextInput
                label="Адрес занятий"
                placeholder="Москва, ул. Тверская, 1"
                {...form.getInputProps('address')}
              />
              <Select
                label="Таймзона"
                description="Используется для отображения расписания и расчёта времени занятий"
                data={timezones}
                searchable
                {...form.getInputProps('timezone')}
              />

              <Text fw={700} mt="sm">Владелец</Text>
              <Group grow align="flex-start">
                <TextInput label="Имя" {...form.getInputProps('firstName')} />
                <TextInput label="Фамилия" {...form.getInputProps('lastName')} />
              </Group>
              <Button
                type="submit"
                loading={saving}
                leftSection={<IconDeviceFloppy size={16} />}
                w="fit-content"
              >
                Сохранить настройки
              </Button>
            </Stack>
          </form>
        )}
      </Card>
    </RealmShell>
  );
}
