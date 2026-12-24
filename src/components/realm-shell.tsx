'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { Realm } from '@prisma/client';
import {
  AppShell,
  Avatar,
  Badge,
  Burger,
  Button,
  Container,
  Divider,
  Group,
  Loader,
  NavLink,
  Stack,
  Text,
  Title,
  useMantineTheme,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconCalendarMonth,
  IconLayoutDashboard,
  IconListDetails,
  IconLogout,
  IconSettings,
  IconUserCircle,
  IconWebhook,
} from '@tabler/icons-react';
import { clearTokens, getTokens, realmFetch } from '@/lib/client-api';
import shellStyles from './realm-shell.module.css';

type Account = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  realm: Realm;
  businessName?: string | null;
};

type NavItem = {
  href: string;
  label: string;
  color?: string;
  variant?: 'filled' | 'light' | 'subtle';
};

type Props = {
  realm: Realm;
  title: string;
  navItems: NavItem[];
  children: React.ReactNode;
};

const loginPath: Record<Realm, string> = {
  CLIENT: '/client/login',
  BUSINESS: '/business/login',
  PLATFORM: '/platform/login',
};

export function RealmShell({ realm, title, navItems, children }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const theme = useMantineTheme();
  const primaryColor = theme.primaryColor;
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpened, setMobileOpened] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!getTokens(realm)) {
        router.replace(loginPath[realm]);
        return;
      }
      try {
        const data = await realmFetch<{ account: Account }>(realm, '/api/auth/me');
        if (active) setAccount(data.account);
      } catch {
        clearTokens(realm);
        router.replace(loginPath[realm]);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();

    const refreshAccount = () => {
      void realmFetch<{ account: Account }>(realm, '/api/auth/me').then((data) => {
        if (active) setAccount(data.account);
      });
    };
    window.addEventListener('account-updated', refreshAccount);

    return () => {
      active = false;
      window.removeEventListener('account-updated', refreshAccount);
    };
  }, [realm, router]);

  const logout = async () => {
    const tokens = getTokens(realm);
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: tokens?.refreshToken }),
    }).catch(() => undefined);
    clearTokens(realm);
    notifications.show({ title: 'Вы вышли', message: 'Сессия раздела завершена', color: 'gray' });
    router.replace(loginPath[realm]);
  };

  if (loading) {
    return (
      <Group justify="center" py={120}>
        <Loader />
      </Group>
    );
  }

  if (!account) return null;

  const isBusiness = realm === 'BUSINESS';
  const navIcon = (href: string) => {
    if (href.includes('schedule')) return <IconCalendarMonth size={17} />;
    if (href.includes('bookings')) return <IconListDetails size={17} />;
    if (href.includes('webhooks')) return <IconWebhook size={17} />;
    if (href.includes('dashboard') || href === '/platform') return <IconLayoutDashboard size={17} />;
    return <IconUserCircle size={17} />;
  };

  return (
    <AppShell
      header={{ height: 68 }}
      padding="md"
      navbar={isBusiness ? {
        width: 252,
        breakpoint: 'sm',
        collapsed: { mobile: !mobileOpened, desktop: false },
      } : undefined}
    >
      <AppShell.Header bg="white">
        <div className={`${shellStyles.headerInner} ${isBusiness ? shellStyles.businessHeaderInner : ''}`}>
        <Container size="xl" h="100%">
          <Group h="100%" justify="space-between" wrap="nowrap">
            <Group gap="md" wrap="nowrap">
              {isBusiness && (
                <Burger
                  opened={mobileOpened}
                  onClick={() => setMobileOpened((opened) => !opened)}
                  hiddenFrom="sm"
                  size="sm"
                />
              )}
              <Avatar color={primaryColor} radius="xl">
                {account.firstName[0]}
                {account.lastName[0]}
              </Avatar>
              <div className={shellStyles.headerText}>
                <Text fw={700} lineClamp={1}>
                  {isBusiness ? (
                    <>
                      <Text component="span" c={primaryColor} visibleFrom="sm">
                        Ipanema Dance Studio
                      </Text>
                      <Text component="span" visibleFrom="sm"> · </Text>
                      {account.businessName || 'Бизнес'}
                      <Text component="span" visibleFrom="sm"> · {title}</Text>
                    </>
                  ) : title}
                </Text>
                <Text size="xs" c="dimmed" lineClamp={1}>
                  <Text component="span" visibleFrom="sm">
                    {account.firstName} {account.lastName} ·{' '}
                  </Text>
                  {account.phone}
                </Text>
              </div>
            </Group>
            <Group gap="xs" wrap="nowrap">
              <Badge variant="light" visibleFrom="sm">
                {realm}
              </Badge>
              <Button
                variant="subtle"
                color="gray"
                leftSection={<IconLogout size={16} />}
                onClick={logout}
              >
                <Text visibleFrom="sm">Выйти</Text>
              </Button>
            </Group>
          </Group>
        </Container>
        </div>
      </AppShell.Header>
      {isBusiness && (
        <AppShell.Navbar p="md">
          <Stack h="100%" gap="xs">
            {navItems.map((item) => (
              <NavLink
                key={item.href}
                href={item.href}
                label={item.label}
                active={pathname === item.href}
                variant="light"
                color={primaryColor}
                leftSection={navIcon(item.href)}
                onClick={() => setMobileOpened(false)}
                style={{ borderRadius: 8 }}
              />
            ))}
            <div style={{ marginTop: 'auto' }}>
              <Divider mb="sm" />
              <NavLink
                href="/business/settings"
                label="Настройки"
                active={pathname === '/business/settings'}
                variant="light"
                color={primaryColor}
                leftSection={<IconSettings size={17} />}
                onClick={() => setMobileOpened(false)}
                style={{ borderRadius: 8 }}
              />
            </div>
          </Stack>
        </AppShell.Navbar>
      )}
      <AppShell.Main>
        <Container size="xl">
          {!isBusiness && (
            <Group mb="xl" gap="xs" wrap="wrap">
              {navItems.map((item) =>
                item.variant === 'light' ? (
                  <Button
                    key={item.href}
                    component="a"
                    href={item.href}
                    variant="light"
                    color={item.color ?? primaryColor}
                    radius="md"
                    leftSection={navIcon(item.href)}
                  >
                    {item.label}
                  </Button>
                ) : (
                  <NavLink
                    key={item.href}
                    href={item.href}
                    label={item.label}
                    active={pathname === item.href}
                    variant={pathname === item.href ? 'filled' : 'subtle'}
                    color={item.color ?? primaryColor}
                    style={{ width: 'auto', borderRadius: 8 }}
                    leftSection={navIcon(item.href)}
                  />
                ),
              )}
            </Group>
          )}
          <Stack gap="lg">{children}</Stack>
        </Container>
      </AppShell.Main>
    </AppShell>
  );
}

export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <Group justify="space-between" align="flex-start" wrap="wrap">
      <div>
        <Title order={1} size="h2">
          {title}
        </Title>
        {description && <Text c="dimmed">{description}</Text>}
      </div>
      {action}
    </Group>
  );
}
