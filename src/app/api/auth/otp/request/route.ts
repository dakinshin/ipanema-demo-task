import { NextRequest, NextResponse } from 'next/server';
import { otpRequestSchema } from '@/lib/validation';
import { sendMockSms } from '@/lib/sms';
import { jsonError } from '@/lib/api';

export async function POST(request: NextRequest) {
  try {
    const input = otpRequestSchema.parse(await request.json());
    await sendMockSms({
      phone: input.phone,
      realm: input.realm,
      templateType: input.purpose === 'register' ? 'registration_otp' : 'login_otp',
      body: 'Код подтверждения: 0000. Никому не сообщайте код.',
    });

    return NextResponse.json({
      ok: true,
      message: 'Код отправлен. Для тестового стенда используйте 0000.',
    });
  } catch (error) {
    return jsonError(error);
  }
}
