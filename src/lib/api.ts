import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { AuthError } from './auth';
import { ZodError } from 'zod';

export function jsonError(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: 'Проверьте заполнение формы', issues: error.issues },
      { status: 400 },
    );
  }

  if (error instanceof Error) {
    const status = /уже существует|места закончились|уже зарегистрирован/.test(error.message) ? 409 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 });
}

export function requestMeta(request: NextRequest) {
  return {
    ip:
      request.headers.get('x-forwarded-for') ??
      request.headers.get('x-real-ip') ??
      undefined,
    userAgent: request.headers.get('user-agent') ?? undefined,
  };
}
