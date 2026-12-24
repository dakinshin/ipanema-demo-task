'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Code,
  Group,
  Loader,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconRefresh, IconSend } from '@tabler/icons-react';
import { PageHeading, RealmShell } from '@/components/realm-shell';
import { realmFetch } from '@/lib/client-api';
import { formatDateTime } from '@/lib/format';
import { webhookStatusLabel } from '@/lib/platform-status';

type WebhookEvent = {
  id: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  status: string;
  attempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  payload: unknown;
  createdAt: string;
  updatedAt: string;
  business: { id: string; name: string } | null;
};

type WebhookDelivery = {
  id: string;
  eventId: string;
  eventType: string;
  payload: unknown;
  receivedAt: string;
};

export default function PlatformWebhooksPage() {
  const [data, setData] = useState<{
    events: WebhookEvent[];
    deliveries: WebhookDelivery[];
  } | null>(null);
  const [dispatching, setDispatching] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await realmFetch('PLATFORM', '/api/platform/webhooks'));
    } catch (error) {
      notifications.show({ title: 'Ошибка', message: String(error), color: 'red' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dispatch = async () => {
    setDispatching(true);
    try {
      const result = await realmFetch<{ results: Array<{ ok: boolean }> }>(
        'PLATFORM',
        '/api/platform/webhook/dispatch',
        { method: 'POST' },
      );
      const sent = result.results.filter((item) => item.ok).length;
      const failed = result.results.length - sent;
      notifications.show({
        title: 'Отправка вебхуков завершена',
        message: `Успешно: ${sent}, ошибок: ${failed}`,
        color: failed ? 'orange' : 'green',
      });
      await load();
    } catch (error) {
      notifications.show({ title: 'Не удалось отправить вебхуки', message: String(error), color: 'red' });
    } finally {
      setDispatching(false);
    }
  };

  const statusColor = (status: string) => {
    if (status === 'SENT') return 'teal';
    if (status === 'FAILED') return 'red';
    return 'blue';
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
      <PageHeading
        title="Вебхуки"
        description="Исходящая очередь событий и входящие доставки mock-сервиса."
        action={
          <Group gap="sm">
            <Button variant="light" leftSection={<IconRefresh size={16} />} onClick={load}>
              Обновить
            </Button>
            <Button leftSection={<IconSend size={16} />} loading={dispatching} onClick={dispatch}>
              Отправить ожидающие
            </Button>
          </Group>
        }
      />

      {!data ? <Group justify="center" py="xl"><Loader /></Group> : (
        <>
          <Card radius="lg" padding="lg">
            <Group justify="space-between" mb="md">
              <div>
                <Title order={2} size="h3">Исходящая очередь</Title>
                <Text size="sm" c="dimmed">Последние 100 событий transactional outbox.</Text>
              </div>
              <Badge variant="light">{data.events.length}</Badge>
            </Group>
            <Table.ScrollContainer minWidth={1180}>
              <Table striped highlightOnHover verticalSpacing="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Создано</Table.Th>
                    <Table.Th>Событие</Table.Th>
                    <Table.Th>Бизнес</Table.Th>
                    <Table.Th>Статус</Table.Th>
                    <Table.Th>Попытки</Table.Th>
                    <Table.Th>Следующая попытка</Table.Th>
                    <Table.Th>Ошибка</Table.Th>
                    <Table.Th>Payload</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {data.events.map((event) => (
                    <Table.Tr key={event.id}>
                      <Table.Td>{formatDateTime(event.createdAt)}</Table.Td>
                      <Table.Td>
                        <Text fw={600}>{event.eventType}</Text>
                        <Text size="xs" c="dimmed">{event.aggregateType}: {event.aggregateId}</Text>
                      </Table.Td>
                      <Table.Td>{event.business?.name ?? '—'}</Table.Td>
                      <Table.Td>
                        <Badge color={statusColor(event.status)}>{webhookStatusLabel(event.status)}</Badge>
                      </Table.Td>
                      <Table.Td>{event.attempts}</Table.Td>
                      <Table.Td>{formatDateTime(event.nextAttemptAt)}</Table.Td>
                      <Table.Td><Text size="sm" c={event.lastError ? 'red' : 'dimmed'}>{event.lastError ?? '—'}</Text></Table.Td>
                      <Table.Td>
                        <Code block maw={320} mah={140} style={{ overflow: 'auto', whiteSpace: 'pre-wrap' }}>
                          {JSON.stringify(event.payload, null, 2)}
                        </Code>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
            {data.events.length === 0 && <Text c="dimmed" mt="md">Исходящих событий пока нет.</Text>}
          </Card>

          <Card radius="lg" padding="lg">
            <Group justify="space-between" mb="md">
              <div>
                <Title order={2} size="h3">Входящие mock-доставки</Title>
                <Text size="sm" c="dimmed">Последние 100 событий, полученных тестовым webhook-сервисом.</Text>
              </div>
              <Badge variant="light" color="teal">{data.deliveries.length}</Badge>
            </Group>
            <Table.ScrollContainer minWidth={780}>
              <Table striped highlightOnHover verticalSpacing="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Получено</Table.Th>
                    <Table.Th>Событие</Table.Th>
                    <Table.Th>ID события</Table.Th>
                    <Table.Th>Payload</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {data.deliveries.map((delivery) => (
                    <Table.Tr key={delivery.id}>
                      <Table.Td>{formatDateTime(delivery.receivedAt)}</Table.Td>
                      <Table.Td><Text fw={600}>{delivery.eventType}</Text></Table.Td>
                      <Table.Td><Text size="xs">{delivery.eventId}</Text></Table.Td>
                      <Table.Td>
                        <Code block maw={520} mah={160} style={{ overflow: 'auto', whiteSpace: 'pre-wrap' }}>
                          {JSON.stringify(delivery.payload, null, 2)}
                        </Code>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
            {data.deliveries.length === 0 && <Text c="dimmed" mt="md">Входящих доставок пока нет.</Text>}
          </Card>
        </>
      )}
    </RealmShell>
  );
}
