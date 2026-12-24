'use client';

import { useEffect, useState } from 'react';
import { Badge, Card, Group, Loader, Table, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { PageHeading, RealmShell } from '@/components/realm-shell';
import { realmFetch } from '@/lib/client-api';
import { formatDateTime } from '@/lib/format';
import { smsStatusLabel } from '@/lib/platform-status';

type SmsMessage = {
  id: string;
  realm: string | null;
  recipientPhone: string;
  templateType: string;
  body: string;
  provider: string;
  status: string;
  createdAt: string;
  errorMessage: string | null;
};

export default function PlatformSmsPage() {
  const [messages, setMessages] = useState<SmsMessage[] | null>(null);
  const [search, setSearch] = useState('');

  const load = async (value = '') => {
    try {
      const query = value ? `?search=${encodeURIComponent(value)}` : '';
      const data = await realmFetch<{ messages: SmsMessage[] }>('PLATFORM', `/api/platform/sms${query}`);
      setMessages(data.messages);
    } catch (error) {
      notifications.show({ title: 'Ошибка', message: String(error), color: 'red' });
    }
  };

  useEffect(() => { void load(); }, []);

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
      <PageHeading title="Журнал SMS" description="Все сообщения mock-провайдера, включая OTP-код 0000." />
      <Card radius="lg" padding="lg">
        <Group mb="lg">
          <TextInput
            placeholder="Поиск по номеру"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            onKeyDown={(event) => event.key === 'Enter' && load(search)}
          />
        </Group>
        {!messages ? <Group justify="center" py="xl"><Loader /></Group> : (
          <Table.ScrollContainer minWidth={1050}>
            <Table striped highlightOnHover verticalSpacing="sm">
              <Table.Thead><Table.Tr><Table.Th>Время</Table.Th><Table.Th>Получатель</Table.Th><Table.Th>Realm</Table.Th><Table.Th>Тип</Table.Th><Table.Th>Текст</Table.Th><Table.Th>Статус</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {messages.map((sms) => (
                  <Table.Tr key={sms.id}>
                    <Table.Td>{formatDateTime(sms.createdAt)}</Table.Td>
                    <Table.Td><Text fw={600}>{sms.recipientPhone}</Text></Table.Td>
                    <Table.Td>{sms.realm ? <Badge variant="light">{sms.realm}</Badge> : '—'}</Table.Td>
                    <Table.Td>{sms.templateType}</Table.Td>
                    <Table.Td><Text maw={360}>{sms.body}</Text></Table.Td>
                    <Table.Td>
                      <Badge color={sms.status === 'DELIVERED' ? 'teal' : sms.status === 'FAILED' ? 'red' : 'blue'}>{smsStatusLabel(sms.status)}</Badge>
                      {sms.errorMessage && <Text size="xs" c="red">{sms.errorMessage}</Text>}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Card>
    </RealmShell>
  );
}
