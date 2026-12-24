'use client';

import {
  Badge,
  Button,
  Card,
  Container,
  Grid,
  Group,
  List,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import {
  IconArrowRight,
  IconBuildingStore,
  IconCalendarEvent,
  IconCheck,
  IconLayoutDashboard,
  IconShieldLock,
  IconUsers,
} from '@tabler/icons-react';

const portals = [
  {
    title: 'Клиент',
    description: 'Запись к разным бизнесам и управление своими визитами.',
    href: '/client/login',
    icon: IconUsers,
    color: 'blue',
  },
  {
    title: 'Бизнес',
    description: 'Расписание, групповые и индивидуальные слоты, записи клиентов.',
    href: '/business/login',
    icon: IconBuildingStore,
    color: 'teal',
  },
  {
    title: 'Платформа',
    description: 'Бизнесы, аккаунты, статистика, SMS и аудит действий.',
    href: '/platform/login',
    icon: IconShieldLock,
    color: 'violet',
  },
];

export default function Home() {
  return (
    <main>
      <Container size="xl" py={{ base: 32, md: 72 }}>
        <Paper className="hero-surface" radius={28} p={{ base: 'xl', md: 56 }} bg="white" shadow="sm">
          <Grid align="center">
            <Grid.Col span={{ base: 12, md: 7 }}>
              <Stack gap="xl">
                <Badge size="lg" variant="light" color="teal" w="fit-content">
                  Рабочий прототип онлайн-записи
                </Badge>
                <div>
                  <Title order={1} fz={{ base: 38, md: 58 }} lh={1.05}>
                    Запись клиентов без лишней настройки
                  </Title>
                  <Text size="lg" c="dimmed" mt="md" maw={660}>
                    Регистрация по телефону, гибкое расписание по дням, индивидуальные и групповые
                    занятия, личный кабинет клиента и управление сервисом на уровне платформы.
                  </Text>
                </div>
                <Group>
                  <Button component="a" href="/business/register" size="md" rightSection={<IconArrowRight size={18} />}>
                    Создать бизнес
                  </Button>
                  <Button component="a" href="/b/demo-studio" size="md" variant="light">
                    Открыть демо-календарь
                  </Button>
                </Group>
              </Stack>
            </Grid.Col>
            <Grid.Col span={{ base: 12, md: 5 }}>
              <Card radius="lg" p="xl" bg="teal.0">
                <Stack>
                  <ThemeIcon size={48} radius="xl" variant="filled" color="teal">
                    <IconCalendarEvent size={28} />
                  </ThemeIcon>
                  <Title order={2} size="h3">
                    Что уже работает
                  </Title>
                  <List
                    spacing="sm"
                    icon={
                      <ThemeIcon color="teal" size={22} radius="xl">
                        <IconCheck size={14} />
                      </ThemeIcon>
                    }
                  >
                    <List.Item>Три независимых входа по телефону и коду 0000</List.Item>
                    <List.Item>Расписание по шаблонам и отдельным дням</List.Item>
                    <List.Item>Контроль вместимости групповых слотов</List.Item>
                    <List.Item>Отмена записи и освобождение места</List.Item>
                    <List.Item>Webhook outbox и журнал SMS</List.Item>
                  </List>
                </Stack>
              </Card>
            </Grid.Col>
          </Grid>
        </Paper>

        <SimpleGrid cols={{ base: 1, md: 3 }} mt={40} spacing="lg">
          {portals.map((portal) => (
            <Card key={portal.href} component="a" href={portal.href} padding="xl" radius="lg" shadow="sm">
              <ThemeIcon size={46} radius="lg" color={portal.color} variant="light">
                <portal.icon size={26} />
              </ThemeIcon>
              <Title order={2} size="h3" mt="md">
                {portal.title}
              </Title>
              <Text c="dimmed" mt={6} mb="xl">
                {portal.description}
              </Text>
              <Group gap={6} c={`${portal.color}.7`} fw={700}>
                Войти <IconArrowRight size={16} />
              </Group>
            </Card>
          ))}
        </SimpleGrid>

        <Grid mt={40}>
          <Grid.Col span={{ base: 12, md: 7 }}>
            <Card radius="lg" p="xl">
              <Title order={2} size="h3">
                Демо-аккаунты
              </Title>
              <SimpleGrid cols={{ base: 1, sm: 3 }} mt="lg">
                <Stack gap={2}>
                  <Text fw={700}>Платформа</Text>
                  <Text size="sm">+7 999 000-00-00</Text>
                </Stack>
                <Stack gap={2}>
                  <Text fw={700}>Бизнес</Text>
                  <Text size="sm">+7 999 111-11-11</Text>
                </Stack>
                <Stack gap={2}>
                  <Text fw={700}>Клиент</Text>
                  <Text size="sm">+7 999 222-22-22</Text>
                </Stack>
              </SimpleGrid>
              <Text c="dimmed" mt="lg">
                Код подтверждения для всех аккаунтов: <b>0000</b>. Публичная ссылка демо-бизнеса:{' '}
                <Text component="a" href="/b/demo-studio" c="teal" fw={700}>
                  /b/demo-studio
                </Text>
              </Text>
            </Card>
          </Grid.Col>
          <Grid.Col span={{ base: 12, md: 5 }}>
            <Card radius="lg" p="xl" bg="dark.8" c="white">
              <ThemeIcon size={44} radius="lg" variant="light" color="teal">
                <IconLayoutDashboard size={24} />
              </ThemeIcon>
              <Title order={2} size="h3" mt="md">
                Быстрый сценарий проверки
              </Title>
              <Text c="gray.3" mt="xs">
                Войдите бизнесом, измените расписание, затем откройте публичную ссылку и запишите
                клиента. Запись появится в кабинетах клиента, бизнеса и платформы.
              </Text>
            </Card>
          </Grid.Col>
        </Grid>
      </Container>
    </main>
  );
}
