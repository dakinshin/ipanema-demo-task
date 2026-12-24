'use client';

import { useEffect, useState } from 'react';
import {
  Badge,
  Card,
  Grid,
  Group,
  Loader,
  SimpleGrid,
  Table,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import {
  IconBuildingStore,
  IconCalendarEvent,
  IconMessage,
  IconUsers,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { PageHeading, RealmShell } from '@/components/realm-shell';
import { realmFetch } from '@/lib/client-api';
import { formatDateTime } from '@/lib/format';
import { formatAuditAction, formatAuditEntity } from '@/lib/audit-labels';
import { smsStatusLabel } from '@/lib/platform-status';

type Overview = {
  stats: {
    businesses: number;
    activeBusinesses: number;
    accounts: number;
    clientAccounts: number;
    businessAccounts: number;
    bookings: number;
    cancelled: number;
    smsMessages: number;
  };
  recentAudit: Array<{ id: string; action: string; entityType: string; createdAt: string }>;
  recentSms: Array<{ id: string; recipientPhone: string; body: string; status: string; createdAt: string }>;
};

export default function PlatformOverviewPage() {
  const [data, setData] = useState<Overview | null>(null);

  useEffect(() => {
    realmFetch<Overview>('PLATFORM', '/api/platform/overview')
      .then(setData)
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
      {!data ? <Group justify="center" py="xl"><Loader /></Group> : (
        <>
          <PageHeading title="Обзор платформы" description="Ключевые показатели и последние события." />
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
            {[
              ['Бизнесы', `${data.stats.activeBusinesses}/${data.stats.businesses}`, IconBuildingStore],
              ['Аккаунты', String(data.stats.accounts), IconUsers],
              ['Записи', `${data.stats.bookings} / отмен ${data.stats.cancelled}`, IconCalendarEvent],
              ['SMS', String(data.stats.smsMessages), IconMessage],
            ].map(([label, value, Icon]) => (
              <Card key={String(label)} radius="lg" padding="lg">
                <Group justify="space-between">
                  <div>
                    <Text c="dimmed" size="sm">{String(label)}</Text>
                    <Title order={2}>{String(value)}</Title>
                  </div>
                  <ThemeIcon color="violet" variant="light" size={44} radius="lg">
                    <Icon size={24} />
                  </ThemeIcon>
                </Group>
              </Card>
            ))}
          </SimpleGrid>
          <Grid>
            <Grid.Col span={{ base: 12, lg: 7 }}>
              <Card radius="lg" padding="lg" h="100%">
                <Title order={2} size="h3" mb="md">Последние SMS</Title>
                <Table.ScrollContainer minWidth={620}>
                  <Table verticalSpacing="sm">
                    <Table.Thead><Table.Tr><Table.Th>Время</Table.Th><Table.Th>Телефон</Table.Th><Table.Th>Текст</Table.Th><Table.Th>Статус</Table.Th></Table.Tr></Table.Thead>
                    <Table.Tbody>
                      {data.recentSms.map((sms) => (
                        <Table.Tr key={sms.id}>
                          <Table.Td>{formatDateTime(sms.createdAt)}</Table.Td>
                          <Table.Td>{sms.recipientPhone}</Table.Td>
                          <Table.Td><Text lineClamp={1} maw={260}>{sms.body}</Text></Table.Td>
                          <Table.Td><Badge color="teal">{smsStatusLabel(sms.status)}</Badge></Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              </Card>
            </Grid.Col>
            <Grid.Col span={{ base: 12, lg: 5 }}>
              <Card radius="lg" padding="lg" h="100%">
                <Title order={2} size="h3" mb="md">Последние действия</Title>
                <Table verticalSpacing="sm">
                  <Table.Tbody>
                    {data.recentAudit.map((log) => (
                      <Table.Tr key={log.id}>
                        <Table.Td>
                          <Text fw={600}>{formatAuditAction(log.action)}</Text>
                          <Text size="xs" c="dimmed">{formatAuditEntity(log.entityType)}</Text>
                        </Table.Td>
                        <Table.Td ta="right"><Text size="xs">{formatDateTime(log.createdAt)}</Text></Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Card>
            </Grid.Col>
          </Grid>
        </>
      )}
    </RealmShell>
  );
}
