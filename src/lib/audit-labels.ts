const actionLabels: Record<string, string> = {
  'system.seeded': 'Система инициализирована',
  'business.registered': 'Бизнес зарегистрирован',
  'business.updated': 'Данные бизнеса изменены',
  'business.blocked': 'Бизнес заблокирован',
  'business.restored': 'Бизнес разблокирован',
  'business.deleted': 'Бизнес удалён',
  'business.settings_updated': 'Настройки бизнеса изменены',
  'account.updated': 'Аккаунт изменён',
  'account.blocked': 'Аккаунт заблокирован',
  'account.restored': 'Аккаунт разблокирован',
  'account.deleted': 'Аккаунт удалён',
  'account.sessions_revoked': 'Сессии аккаунта сброшены',
  'booking.created': 'Создана запись',
  'booking.cancelled': 'Запись отменена',
  'booking.cancelled_by_business': 'Запись отменена администратором бизнеса',
  'booking.completed': 'Запись завершена',
  'schedule.updated': 'Расписание изменено',
  'sms.viewed': 'Просмотрен журнал SMS',
};

const entityLabels: Record<string, string> = {
  Business: 'Бизнес',
  Account: 'Аккаунт',
  Booking: 'Запись',
  Schedule: 'Расписание',
  System: 'Система',
  SmsMessage: 'SMS-сообщение',
};

export function formatAuditAction(action: string) {
  return actionLabels[action] ?? action.replaceAll('.', ' ');
}

export function formatAuditEntity(entityType: string) {
  return entityLabels[entityType] ?? entityType;
}
