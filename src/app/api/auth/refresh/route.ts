import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { refreshSession } from '@/lib/auth';
import { jsonError } from '@/lib/api';

const schema = z.object({ refreshToken: z.string().min(1) });

export async function POST(request: NextRequest) {
  try {
    const { refreshToken } = schema.parse(await request.json());
    const result = await refreshSession(refreshToken);
    return NextResponse.json({ tokens: result.tokens });
  } catch (error) {
    return jsonError(error);
  }
}
