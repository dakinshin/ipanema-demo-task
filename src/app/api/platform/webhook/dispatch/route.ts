import { NextRequest, NextResponse } from 'next/server';
import { requirePlatform } from '@/lib/platform';
import { jsonError } from '@/lib/api';
import { dispatchPendingWebhooks } from '@/lib/webhook';

export async function POST(request: NextRequest) {
  try {
    await requirePlatform(request);
    const results = await dispatchPendingWebhooks(50);
    return NextResponse.json({ results });
  } catch (error) {
    return jsonError(error);
  }
}
