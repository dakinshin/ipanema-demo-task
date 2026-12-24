import { z } from 'zod';
import { normalizePhone } from './phone';

export const realmSchema = z.enum(['CLIENT', 'BUSINESS', 'PLATFORM']);

export const phoneSchema = z
  .string()
  .trim()
  .min(10, 'Укажите телефон')
  .transform(normalizePhone)
  .refine((value) => /^\+7\d{10}$/.test(value), 'Телефон должен быть в российском формате');

export const registerSchema = z.object({
  realm: realmSchema,
  firstName: z.string().trim().min(1, 'Укажите имя').max(80),
  lastName: z.string().trim().min(1, 'Укажите фамилию').max(80),
  phone: phoneSchema,
  code: z.string().trim().regex(/^0000$/, 'Для теста используйте код 0000'),
  businessName: z.string().trim().max(120).optional(),
});

export const loginSchema = z.object({
  realm: realmSchema,
  phone: phoneSchema,
  code: z.string().trim().regex(/^0000$/, 'Для теста используйте код 0000'),
});

export const otpRequestSchema = z.object({
  realm: realmSchema,
  phone: phoneSchema,
  purpose: z.enum(['login', 'register']).default('login'),
});

const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Укажите дату');
const timeStringSchema = z.string().regex(/^\d{2}:\d{2}$/, 'Укажите время');
const formatSchema = z.enum(['INDIVIDUAL', 'GROUP']);
const capacitySchema = z.coerce.number().int().min(1).max(100).default(1);
const noteSchema = z.string().trim().max(500).optional();

export const recurringSessionSchema = z
  .object({
    mode: z.literal('RECURRING'),
    weekday: z.coerce.number().int().min(0).max(6),
    startDate: dateStringSchema,
    endDate: dateStringSchema,
    startTime: timeStringSchema,
    note: noteSchema,
    format: formatSchema,
    capacity: capacitySchema,
  })
  .refine((value) => value.startDate <= value.endDate, {
    message: 'Дата окончания должна быть не раньше даты начала',
    path: ['endDate'],
  });

export const singleSessionSchema = z.object({
  mode: z.literal('SINGLE'),
  date: dateStringSchema,
  startTime: timeStringSchema,
  note: noteSchema,
  format: formatSchema,
  capacity: capacitySchema,
});

export const flexibleSessionSchema = z
  .object({
    mode: z.literal('FLEXIBLE'),
    entries: z
      .array(z.object({ date: dateStringSchema, startTime: timeStringSchema }))
      .min(1, 'Добавьте хотя бы один день'),
    note: noteSchema,
    format: formatSchema,
    capacity: capacitySchema,
  });

export const sessionSchema = z.discriminatedUnion('mode', [
  recurringSessionSchema,
  singleSessionSchema,
  flexibleSessionSchema,
]);

export const slotUpdateSchema = z.object({
  date: dateStringSchema,
  startTime: timeStringSchema,
  note: noteSchema,
  format: formatSchema,
  capacity: capacitySchema,
});

export const slotSelectionSchema = z.object({
  slotId: z.string().min(1),
});

export const clientIdentifySchema = z.object({
  phone: phoneSchema,
  code: z.string().trim().regex(/^0000$/, 'Для теста используйте код 0000'),
});

export const guestBookingSchema = z.object({
  slotId: z.string().min(1),
  firstName: z.string().trim().max(80).optional(),
  lastName: z.string().trim().max(80).optional(),
  phone: phoneSchema,
  code: z.string().trim().regex(/^0000$/, 'Для теста используйте код 0000'),
});
