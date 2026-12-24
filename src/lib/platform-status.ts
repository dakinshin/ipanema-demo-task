const accountStatusLabels: Record<string, string> = {
  ACTIVE: 'Активен',
  BLOCKED: 'Заблокирован',
  DELETED: 'Удалён',
};

const smsStatusLabels: Record<string, string> = {
  QUEUED: 'В очереди',
  SENT: 'Отправлено',
  DELIVERED: 'Доставлено',
  FAILED: 'Ошибка',
};

export function accountStatusLabel(status: string) {
  return accountStatusLabels[status] ?? status;
}

export function smsStatusLabel(status: string) {
  return smsStatusLabels[status] ?? status;
}

const webhookStatusLabels: Record<string, string> = {
  PENDING: 'Ожидает отправки',
  SENT: 'Отправлено',
  FAILED: 'Ошибка',
};

export function webhookStatusLabel(status: string) {
  return webhookStatusLabels[status] ?? status;
}
