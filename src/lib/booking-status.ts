export const bookingStatusLabels: Record<string, string> = {
  CONFIRMED: 'Подтверждена',
  CANCELLED: 'Отменена',
  COMPLETED: 'Завершена',
  NO_SHOW: 'Не пришёл',
};

export const bookingStatusColors: Record<string, string> = {
  CONFIRMED: 'teal',
  CANCELLED: 'red',
  COMPLETED: 'blue',
  NO_SHOW: 'orange',
};

export const bookingStatusOptions = Object.entries(bookingStatusLabels).map(([value, label]) => ({
  value,
  label,
}));

export function bookingStatusLabel(status: string) {
  return bookingStatusLabels[status] ?? status;
}
