'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Realm } from '@prisma/client';
import {
  Alert,
  Anchor,
  Button,
  Card,
  Container,
  Group,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
  useMantineTheme,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { IconArrowLeft, IconShieldLock, IconTruckDelivery } from '@tabler/icons-react';
import { realmFetch, saveTokens } from '@/lib/client-api';
import { PhoneInput } from '@/components/phone-input';
import { isRussianPhone } from '@/lib/phone';
import { useResendCountdown } from '@/hooks/use-resend-countdown';

type Props = {
  realm: Realm;
  mode: 'login' | 'register';
};

const labels: Record<Realm, string> = {
  CLIENT: 'Клиент',
  BUSINESS: 'Бизнес',
  PLATFORM: 'Платформа',
};

const redirects: Record<Realm, string> = {
  CLIENT: '/client/bookings',
  BUSINESS: '/business/dashboard',
  PLATFORM: '/platform',
};

export function RealmAuthPage({ realm, mode }: Props) {
  const router = useRouter();
  const theme = useMantineTheme();
  const primaryColor = theme.primaryColor;
  const [loading, setLoading] = useState(false);
  const [otpRequested, setOtpRequested] = useState(false);
  const [checkingPhone, setCheckingPhone] = useState(false);
  const [clientPhoneChecked, setClientPhoneChecked] = useState(false);
  const [clientNeedsRegistration, setClientNeedsRegistration] = useState(false);
  const {
    remaining: resendRemaining,
    canResend,
    startCooldown,
    resetCooldown,
  } = useResendCountdown(30);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const isClientFlow = realm === 'CLIENT';
  const showClientRegistration = isClientFlow && clientPhoneChecked && clientNeedsRegistration;
  const shouldValidateName = mode === 'register' || showClientRegistration;
  const form = useForm({
    initialValues: {
      firstName: '',
      lastName: '',
      phone: '',
      businessName: '',
      code: '',
    },
    validate: {
      firstName: (value) => (shouldValidateName && !value.trim() ? 'Укажите имя' : null),
      lastName: (value) => (shouldValidateName && !value.trim() ? 'Укажите фамилию' : null),
      phone: (value) => (isRussianPhone(value) ? null : 'Укажите телефон'),
      code: (value) => (value !== '0000' ? 'Для теста используйте 0000' : null),
    },
  });

  const destinationForRealm = async () => {
    if (realm !== 'BUSINESS') return redirects[realm];

    try {
      const overview = await realmFetch<{ stats: { upcomingSessions: number } }>(
        'BUSINESS',
        '/api/business/overview',
      );
      return overview.stats.upcomingSessions > 0 ? '/business/dashboard' : '/business/schedule';
    } catch {
      return redirects[realm];
    }
  };

  const requestCode = async () => {
    if (!isRussianPhone(form.values.phone)) {
      notifications.show({ title: 'Проверьте телефон', message: 'Введите корректный номер', color: 'red' });
      return;
    }

    try {
      const response = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ realm, phone: form.values.phone, purpose: mode }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось отправить код');
      setOtpRequested(true);
      startCooldown();
      requestAnimationFrame(() => codeInputRef.current?.focus());
      notifications.show({
        title: 'SMS отправлена',
        message: 'Тестовый код: 0000. Сообщение доступно в журнале платформенной админки.',
        color: primaryColor,
      });
    } catch (error) {
      notifications.show({ title: 'Ошибка', message: String(error), color: 'red' });
    }
  };

  const submit = form.onSubmit(async (values) => {
    if (isClientFlow && !clientPhoneChecked) {
      setCheckingPhone(true);
      try {
        const checkResponse = await fetch('/api/auth/client/check-phone', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ phone: values.phone }),
        });
        const checkData = await checkResponse.json();
        if (!checkResponse.ok) throw new Error(checkData.error || 'Не удалось проверить телефон');

        if (!checkData.exists) {
          setClientNeedsRegistration(true);
          setClientPhoneChecked(true);
          return;
        }

        const loginResponse = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ realm, ...values }),
        });
        const loginData = await loginResponse.json();
        if (!loginResponse.ok) throw new Error(loginData.error || 'Не удалось выполнить вход');
        saveTokens(realm, loginData.tokens);
        router.push(await destinationForRealm());
        router.refresh();
      } catch (error) {
        notifications.show({ title: 'Ошибка входа', message: String(error), color: 'red' });
      } finally {
        setCheckingPhone(false);
      }
      return;
    }

    setLoading(true);
    try {
      const endpoint = showClientRegistration ? '/api/auth/register' : `/api/auth/${mode}`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ realm, ...values }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось выполнить вход');
      saveTokens(realm, data.tokens);
      router.push(await destinationForRealm());
      router.refresh();
    } catch (error) {
      notifications.show({ title: 'Ошибка входа', message: String(error), color: 'red' });
    } finally {
      setLoading(false);
    }
  });

  const changeClientPhone = () => {
    setClientPhoneChecked(false);
    setClientNeedsRegistration(false);
    setOtpRequested(false);
    resetCooldown();
    form.setFieldValue('code', '');
  };

  return (
    <Container size={480} py={{ base: 48, md: 96 }}>
      <Anchor href="/" mb="xl" display="inline-block">
        <Group gap={6}>
          <IconArrowLeft size={16} />
          На главную
        </Group>
      </Anchor>

      <Paper shadow="md" p={{ base: 'lg', sm: 'xl' }} radius="lg">
        <Stack gap="lg">
          <div>
            <Text c={`${primaryColor}.7`} fw={700} size="sm" tt="uppercase">
              {labels[realm]}
            </Text>
            <Title order={1} size="h2" mt={4}>
              {mode === 'register' ? 'Регистрация' : 'Вход в кабинет'}
            </Title>
            <Text c="dimmed" mt={6}>
              {isClientFlow
                ? showClientRegistration
                  ? 'Номер подтверждён. Укажите имя и фамилию, чтобы создать аккаунт.'
                  : 'Введите номер телефона, получите код и подтвердите его.'
                : mode === 'register'
                  ? 'Укажите действующий номер телефона'
                  : 'Введите телефон и код подтверждения 0000.'}
            </Text>
          </div>

          <Alert color={primaryColor} variant="light" icon={<IconTruckDelivery size={18} />}>
            На ваш номер телефона будет направлено SMS сообщение
          </Alert>

          {realm === 'PLATFORM' && mode === 'login' && (
            <Alert color={primaryColor} variant="light" icon={<IconShieldLock size={18} />}>
              Демо-доступ: <b>+7 (999) 000-00-00</b>, код <b>0000</b>.
            </Alert>
          )}

          <form onSubmit={submit}>
            <Stack>
              {mode === 'register' && !isClientFlow && (
                <Group grow align="flex-start">
                  <TextInput label="Имя" placeholder="Анна" {...form.getInputProps('firstName')} />
                  <TextInput label="Фамилия" placeholder="Смирнова" {...form.getInputProps('lastName')} />
                </Group>
              )}

                  {realm === 'BUSINESS' && mode === 'register' && (
                    <TextInput
                      label="Название бизнеса"
                      placeholder="Студия красоты"
                      description="Можно изменить позже"
                      {...form.getInputProps('businessName')}
                    />
                  )}

              {showClientRegistration ? (
                <Card bg="gray.0" p="md" radius="md">
                  <Stack gap={4}>
                    <Text size="sm" c="dimmed">Телефон</Text>
                    <Group justify="space-between" wrap="nowrap">
                      <Text fw={700}>{form.values.phone}</Text>
                      <Anchor component="button" type="button" size="sm" onClick={changeClientPhone}>
                        Изменить
                      </Anchor>
                    </Group>
                  </Stack>
                </Card>
              ) : (
                <PhoneInput
                  label="Телефон"
                  placeholder="+7 (999) 123-45-67"
                  value={form.values.phone}
                  error={form.errors.phone}
                  onBlur={() => form.validateField('phone')}
                  onValueChange={(phone) => {
                    form.setFieldValue('phone', phone);
                    form.setFieldValue('code', '');
                    setOtpRequested(false);
                    resetCooldown();
                    setClientPhoneChecked(false);
                    setClientNeedsRegistration(false);
                  }}
                />
              )}

              {showClientRegistration && (
                <>
                  <Alert color="teal" title="Код подтверждён">
                    Тестовый код 0000 принят. Осталось заполнить данные клиента.
                  </Alert>
                  <Group grow align="flex-start">
                    <TextInput label="Имя" placeholder="Иван" {...form.getInputProps('firstName')} />
                    <TextInput label="Фамилия" placeholder="Иванов" {...form.getInputProps('lastName')} />
                  </Group>
                  <Button type="submit" loading={loading} disabled={!otpRequested} fullWidth size="md">
                    Зарегистрироваться и войти
                  </Button>
                </>
              )}

              {(!isClientFlow || !clientPhoneChecked) && (
                <>
                  <Group align="flex-end" gap="sm" wrap="nowrap">
                    <TextInput
                      ref={codeInputRef}
                      label="Код из SMS"
                      placeholder="0000"
                      inputMode="numeric"
                      maxLength={4}
                      style={{ flex: 1 }}
                      {...form.getInputProps('code')}
                    />
                    <Button
                      variant="light"
                      onClick={requestCode}
                      type="button"
                      w={168}
                      disabled={!isRussianPhone(form.values.phone) || !canResend}
                    >
                      {canResend ? 'Получить код' : `Повтор через ${resendRemaining}с`}
                    </Button>
                  </Group>

                  <Button
                    type="submit"
                    loading={isClientFlow ? checkingPhone : loading}
                    disabled={!otpRequested}
                    fullWidth
                    size="md"
                  >
                    {isClientFlow ? 'Продолжить' : mode === 'register' ? 'Зарегистрироваться' : 'Войти'}
                  </Button>
                </>
              )}
            </Stack>
          </form>

          <Card bg="gray.0" p="md" radius="md">
            {mode === 'login' ? (
              realm === 'CLIENT' ? (
                <Text size="sm">
                  Нет аккаунта? После проверки номера и кода нужно будет указать имя и фамилию — аккаунт создастся автоматически.
                </Text>
              ) : realm === 'PLATFORM' ? (
                <Text size="sm">Платформенные аккаунты создаются только администратором платформы.</Text>
              ) : (
                <Text size="sm">
                  Нет аккаунта?{' '}
                  <Anchor href={`/${realm.toLowerCase()}/register`}>Зарегистрироваться</Anchor>
                </Text>
              )
            ) : (
              <Text size="sm">
                Уже есть аккаунт?{' '}
                <Anchor href={`/${realm.toLowerCase()}/login`}>Войти</Anchor>
              </Text>
            )}
          </Card>
        </Stack>
      </Paper>
    </Container>
  );
}
