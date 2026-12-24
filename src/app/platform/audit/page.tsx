'use client';

import { useEffect, useState } from 'react';
import { Badge, Card, Code, Group, Loader, Table, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { PageHeading, RealmShell } from '@/components/realm-shell';
import { realmFetch } from '@/lib/client-api';
import { formatDateTime } from '@/lib/format';
import { formatAuditAction, formatAuditEntity } from '@/lib/audit-labels';

type AuditLog = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  before: unknown;
  after: unknown;
  actor: { firstName: string; lastName: string; phone: string; realm: string } | null;
};

export default function PlatformAuditPage() {
  const [logs, setLogs] = useState<AuditLog[] | null>(null);

  useEffect(() => {
    realmFetch<{ logs: AuditLog[] }>('PLATFORM', '/api/platform/audit')
      .then((data) => setLogs(data.logs))
      .catch((error) => notifications.show({ title: 'Ошибка', message: String(error), color: 'red' }));
  }, []);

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
      <PageHeading title="Аудит действий" description="Кто, когда и что изменил на платформе." />
      <Card radius="lg" padding="lg">
        {!logs ? <Group justify="center" py="xl"><Loader /></Group> : (
          <Table.ScrollContainer minWidth={1000}>
            <Table striped highlightOnHover verticalSpacing="sm">
              <Table.Thead><Table.Tr><Table.Th>Время</Table.Th><Table.Th>Актор</Table.Th><Table.Th>Действие</Table.Th><Table.Th>Объект</Table.Th><Table.Th>Данные</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {logs.map((log) => (
                  <Table.Tr key={log.id}>
                    <Table.Td>{formatDateTime(log.createdAt)}</Table.Td>
                    <Table.Td>
                      {log.actor ? (
                        <>
                          <Text size="sm">{log.actor.firstName} {log.actor.lastName}</Text>
                          <Badge size="xs" variant="light">{log.actor.realm}</Badge>
                        </>
                      ) : 'Система'}
                    </Table.Td>
                    <Table.Td><Text fw={600}>{formatAuditAction(log.action)}</Text></Table.Td>
                    <Table.Td>
                      <Text size="sm">{formatAuditEntity(log.entityType)}</Text>
                      <Text size="xs" c="dimmed">{log.entityId}</Text>
                    </Table.Td>
                    <Table.Td>
                      <Code block maw={360} style={{ whiteSpace: 'pre-wrap' }}>
                        {JSON.stringify({ before: log.before, after: log.after }, null, 2)}
                      </Code>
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
