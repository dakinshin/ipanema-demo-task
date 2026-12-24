'use client';

import { useEffect, useState } from 'react';
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  CopyButton,
  Group,
  Loader,
  Modal,
  Table,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { modals } from '@mantine/modals';
import { IconCheck, IconCopy, IconEdit, IconLock, IconLockOpen, IconTrash } from '@tabler/icons-react';
import { PageHeading, RealmShell } from '@/components/realm-shell';
import { realmFetch } from '@/lib/client-api';

type Business = {
  id: string;
  name: string;
  slug: string;
  publicUrl: string;
  isActive: boolean;
  deletedAt: string | null;
  createdAt: string;
  bookingsCount: number;
  owner: { firstName: string; lastName: string; phone: string; status: string } | null;
};

export default function PlatformBusinessesPage() {
  const [businesses, setBusinesses] = useState<Business[] | null>(null);
  const [editing, setEditing] = useState<Business | null>(null);
  const [name, setName] = useState('');

  const load = async () => {
    try {
      const data = await realmFetch<{ businesses: Business[] }>('PLATFORM', '/api/platform/businesses');
      setBusinesses(data.businesses);
    } catch (error) {
      notifications.show({ title: 'Ошибка', message: String(error), color: 'red' });
    }
  };

  useEffect(() => { void load(); }, []);

  const patch = async (business: Business, body: Record<string, unknown>) => {
    try {
      await realmFetch('PLATFORM', `/api/platform/businesses/${business.id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      notifications.show({ title: 'Изменения сохранены', message: business.name, color: 'teal' });
      setEditing(null);
      await load();
    } catch (error) {
      notifications.show({ title: 'Ошибка', message: String(error), color: 'red' });
    }
  };

  const confirmDelete = (business: Business) => {
    modals.openConfirmModal({
      title: 'Удалить бизнес?',
      centered: true,
      children: (
        <Text size="sm">
          Бизнес «{business.name}» будет помечен удалённым и отключён. Публичная страница
          перестанет быть доступна для записи. Это действие нельзя отменить из интерфейса.
        </Text>
      ),
      labels: { confirm: 'Удалить бизнес', cancel: 'Отмена' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await realmFetch('PLATFORM', `/api/platform/businesses/${business.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ deleted: true, isActive: false }),
          });
          notifications.show({ title: 'Бизнес удалён', message: business.name, color: 'red' });
          setEditing(null);
          await load();
        } catch (error) {
          notifications.show({ title: 'Не удалось удалить бизнес', message: String(error), color: 'red' });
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
      <PageHeading title="Бизнесы" description="Блокировка, восстановление и редактирование карточек." />
      <Card radius="lg" padding="lg">
        {!businesses ? <Group justify="center" py="xl"><Loader /></Group> : (
          <Table.ScrollContainer minWidth={1120}>
            <Table striped highlightOnHover verticalSpacing="sm">
              <Table.Thead><Table.Tr><Table.Th>Бизнес</Table.Th><Table.Th>Владелец</Table.Th><Table.Th>Записи</Table.Th><Table.Th>Статус</Table.Th><Table.Th style={{ width: 260 }} ta="right">Действия</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {businesses.map((business) => (
                  <Table.Tr key={business.id}>
                    <Table.Td>
                      <Text fw={700}>{business.name}</Text>
                      <Group gap={4} mt={2} wrap="nowrap">
                        <Text
                          component="a"
                          href={`/b/${business.slug}`}
                          target="_blank"
                          size="xs"
                          c="dimmed"
                          style={{ textDecoration: 'underline' }}
                        >
                          /b/{business.slug}
                        </Text>
                        <CopyButton value={business.publicUrl} timeout={1600}>
                          {({ copied, copy }) => (
                            <Tooltip label={copied ? 'Скопировано' : 'Скопировать ссылку'}>
                              <ActionIcon
                                aria-label="Скопировать публичную ссылку"
                                size="sm"
                                variant="subtle"
                                color={copied ? 'green' : 'gray'}
                                onClick={copy}
                              >
                                {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                              </ActionIcon>
                            </Tooltip>
                          )}
                        </CopyButton>
                      </Group>
                    </Table.Td>
                    <Table.Td>
                      {business.owner ? (
                        <>
                          <Text>{business.owner.firstName} {business.owner.lastName}</Text>
                          <Text size="xs" c="dimmed">{business.owner.phone}</Text>
                        </>
                      ) : '—'}
                    </Table.Td>
                    <Table.Td>{business.bookingsCount}</Table.Td>
                    <Table.Td>
                      <Badge color={business.deletedAt ? 'red' : business.isActive ? 'teal' : 'orange'}>
                        {business.deletedAt ? 'Удалён' : business.isActive ? 'Активен' : 'Заблокирован'}
                      </Badge>
                    </Table.Td>
                    <Table.Td style={{ width: 260 }}>
                      <Group gap={4} wrap="nowrap" justify="flex-end">
                        <Button
                          size="compact-sm"
                          variant="subtle"
                          w={112}
                          leftSection={<IconEdit size={14} />}
                          onClick={() => { setEditing(business); setName(business.name); }}
                        >
                          Изменить
                        </Button>
                        <Button
                          size="compact-sm"
                          variant="subtle"
                          w={112}
                          color={business.isActive ? 'orange' : 'green'}
                          leftSection={business.isActive ? <IconLock size={14} /> : <IconLockOpen size={14} />}
                          onClick={() => patch(business, { isActive: !business.isActive })}
                        >
                          {business.isActive ? 'Блок' : 'Включить'}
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

      <Modal opened={Boolean(editing)} onClose={() => setEditing(null)} title="Редактировать бизнес">
        <TextInput label="Название" value={name} onChange={(event) => setName(event.currentTarget.value)} />
        <Group justify="space-between" mt="lg">
          <Button
            color="red"
            variant="light"
            leftSection={<IconTrash size={16} />}
            disabled={Boolean(editing?.deletedAt)}
            onClick={() => editing && confirmDelete(editing)}
          >
            Удалить бизнес
          </Button>
          <Group gap="sm">
            <Button variant="default" onClick={() => setEditing(null)}>Отмена</Button>
            <Button onClick={() => editing && patch(editing, { name })}>Сохранить</Button>
          </Group>
        </Group>
      </Modal>
    </RealmShell>
  );
}
