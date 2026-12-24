import type { NextRequest } from 'next/server';
import { Realm } from '@prisma/client';
import { requireAuth } from './auth';

export async function requirePlatform(request: NextRequest) {
  return requireAuth(request, Realm.PLATFORM);
}
