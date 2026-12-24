'use client';

import { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Modal,
  Stack,
  Table,
  Text,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { modals } from '@mantine/modals';
import { IconEdit, IconLock, IconLockOpen, IconRefresh, IconTrash } from '@tabler/icons-react';
import { PageHeading, RealmShell } from '@/components/realm-shell';
import { PhoneInput } from '@/components/phone-input';
import { realmFetch } from '@/lib/client-api';
import { formatDateTime } from '@/lib/format';
import { accountStatusLabel } from '@/lib/platform-status';

type Account = {
  id: string;
  realm: 'CLIENT' | 'BUSINESS' | 'PLATFORM';
  firstName: string;
  lastName: string;
  phone: string;
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
  bookingsCount: number;
  sessionsCount: number;
  businesses: Array<{ id: string; name: string; slug: string; active: boolean }>;
};

export default function PlatformAccountsPage() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [editing, setEditing] = useState<Account | null>(null);
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '' });

  const load = async () => {
    try {
      const data = await realmFetch<{ accounts: Account[] }>('PLATFORM', '/api/platform/accounts');
      setAccounts(data.accounts);
    } catch (error) {
      notifications.show({ title: 'Ошибка', message: String(error), color: 'red' });
    }
  };

  useEffect(() => { void load(); }, []);

  const patch = async (account: Account, body: Record<string, unknown>) => {
    try {
      await realmFetch('PLATFORM', `/api/platform/accounts/${account.id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      notifications.show({ title: 'Изменения сохранены', message: account.phone, color: 'teal' });
      setEditing(null);
      await load();
    } catch (error) {
      notifications.show({ title: 'Ошибка', message: String(error), color: 'red' });
    }
  };

  const openEdit = (account: Account) => {
    setEditing(account);
    setForm({ firstName: account.firstName, lastName: account.lastName, phone: account.phone });
  };

  const confirmDelete = (account: Account) => {
    modals.openConfirmModal({
      title: 'Удалить аккаунт?',
      centered: true,
      children: (
        <Text size="sm">
          Аккаунт {account.firstName} {account.lastName} ({account.phone}) будет помечен удалённым,
          а все его сессии завершены. Это действие нельзя отменить из интерфейса.
        </Text>
      ),
      labels: { confirm: 'Удалить аккаунт', cancel: 'Отмена' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await realmFetch('PLATFORM', `/api/platform/accounts/${account.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'DELETED' }),
          });
          notifications.show({ title: 'Аккаунт удалён', message: account.phone, color: 'red' });
          setEditing(null);
          await load();
        } catch (error) {
          notifications.show({ title: 'Не удалось удалить аккаунт', message: String(error), color: 'red' });
        }
      },
    });
  };

  return (
    <RealmShell
      realm="PLATFORM"
      title="Администрирование платформы"
      navItems={[
        { href: '/platform', label: 'Обзор' },
        { href: '/platform/businesses', label: 'Бизнесы' },
        { href: '/platform/accounts', label: 'Аккаунты' },
        { href: '/platform/sms', label: 'SMS' },
        { href: '/platform/webhooks', label: 'Вебхуки' },
        { href: '/platform/audit', label: 'Аудит' },
      ]}
    >
      <PageHeading title="Аккаунты" description="Три независимых realm: клиенты, бизнес и платформа." />
      <Card radius="lg" padding="lg">
        {!accounts ? <Group justify="center" py="xl"><Loader /></Group> : (
          <Table.ScrollContainer minWidth={1200}>
            <Table striped highlightOnHover verticalSpacing="sm">
              <Table.Thead><Table.Tr><Table.Th>Пользователь</Table.Th><Table.Th>Realm</Table.Th><Table.Th>Бизнесы</Table.Th><Table.Th>Активность</Table.Th><Table.Th>Статус</Table.Th><Table.Th style={{ width: 370 }} ta="right">Действия</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {accounts.map((account) => (
                  <Table.Tr key={account.id}>
                    <Table.Td>
                      <Text fw={700}>{account.firstName} {account.lastName}</Text>
                      <Text size="xs" c="dimmed">{account.phone}</Text>
                    </Table.Td>
                    <Table.Td><Badge variant="light">{account.realm}</Badge></Table.Td>
                    <Table.Td>
                      <Stack gap={2}>
                        {account.businesses.length ? account.businesses.map((business) => (
                          <Text size="sm" key={business.id}>{business.name}</Text>
                        )) : <Text size="sm" c="dimmed">—</Text>}
                      </Stack>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">Записей: {account.bookingsCount}</Text>
                      <Text size="xs" c="dimmed">
                        Вход: {account.lastLoginAt ? formatDateTime(account.lastLoginAt) : 'нет'}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge color={account.status === 'ACTIVE' ? 'teal' : account.status === 'BLOCKED' ? 'orange' : 'red'}>
                        {accountStatusLabel(account.status)}
                      </Badge>
                    </Table.Td>
                    <Table.Td style={{ width: 370 }}>
                      <Group gap={3} wrap="nowrap" justify="flex-end">
                        <Button size="compact-sm" variant="subtle" w={112} leftSection={<IconEdit size={14} />} onClick={() => openEdit(account)}>Изменить</Button>
                        <Button
                          size="compact-sm"
                          variant="subtle"
                          w={112}
                          color={account.status === 'ACTIVE' ? 'orange' : 'green'}
                          leftSection={account.status === 'ACTIVE' ? <IconLock size={14} /> : <IconLockOpen size={14} />}
                          onClick={() => patch(account, { status: account.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE' })}
                        >
                          {account.status === 'ACTIVE' ? 'Блок' : 'Включить'}
                        </Button>
                        <Button size="compact-sm" variant="subtle" w={104} leftSection={<IconRefresh size={14} />} onClick={() => patch(account, { revokeSessions: true })}>
                          Сессии
                        </Button>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Card>

      <Modal opened={Boolean(editing)} onClose={() => setEditing(null)} title="Редактировать аккаунт">
        <Stack>
          <TextInput label="Имя" value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.currentTarget.value })} />
          <TextInput label="Фамилия" value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.currentTarget.value })} />
          <PhoneInput label="Телефон" value={form.phone} onValueChange={(phone) => setForm({ ...form, phone })} />
          <Group justify="space-between" mt="md">
            <Button
              color="red"
              variant="light"
              leftSection={<IconTrash size={16} />}
              disabled={editing?.status === 'DELETED'}
              onClick={() => editing && confirmDelete(editing)}
            >
              Удалить аккаунт
            </Button>
            <Group gap="sm">
              <Button variant="default" onClick={() => setEditing(null)}>Отмена</Button>
              <Button onClick={() => editing && patch(editing, form)}>Сохранить</Button>
            </Group>
          </Group>
        </Stack>
      </Modal>
    </RealmShell>
  );
}
