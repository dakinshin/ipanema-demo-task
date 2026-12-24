export function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, '');

  if (digits.length === 11 && digits.startsWith('8')) {
    return `+7${digits.slice(1)}`;
  }

  if (digits.length === 11 && digits.startsWith('7')) {
    return `+${digits}`;
  }

  if (digits.length === 10) {
    return `+7${digits}`;
  }

  return value.startsWith('+') ? `+${digits}` : digits;
}

export function formatPhone(value: string) {
  if (!value.startsWith('+7') || value.length !== 12) return value;
  return `+7 (${value.slice(2, 5)}) ${value.slice(5, 8)}-${value.slice(8, 10)}-${value.slice(10)}`;
}

export function isRussianPhone(value: string) {
  return /^\+7\d{10}$/.test(normalizePhone(value));
}
