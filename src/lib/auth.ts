import type { NextRequest } from 'next/server';
import { AccountStatus, Realm } from '@prisma/client';
import { prisma } from './prisma';
import { signAccessToken, signRefreshToken, verifyToken } from './jwt';

export class AuthError extends Error {
  status = 401;
}

export function getBearerToken(request: NextRequest) {
  const header = request.headers.get('authorization');
  return header?.startsWith('Bearer ') ? header.slice(7) : null;
}

export async function createSessionTokens(accountId: string) {
  const account = await prisma.account.findUnique({ where: { id: accountId } });
  if (!account || account.status !== AccountStatus.ACTIVE) {
    throw new AuthError('Аккаунт недоступен');
  }

  const session = await prisma.authSession.create({
    data: {
      accountId: account.id,
      realm: account.realm,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });

  return {
    account,
    session,
    tokens: {
      accessToken: await signAccessToken(account, session),
      refreshToken: await signRefreshToken(account, session),
    },
  };
}

export async function tokensForExistingSession(sessionId: string) {
  const session = await prisma.authSession.findUnique({
    where: { id: sessionId },
    include: { account: true },
  });

  if (!session || session.revokedAt || session.expiresAt <= new Date()) {
    throw new AuthError('Сессия недействительна');
  }

  if (session.account.status !== AccountStatus.ACTIVE) {
    throw new AuthError('Аккаунт заблокирован');
  }

  return {
    account: session.account,
    session,
    tokens: {
      accessToken: await signAccessToken(session.account, session),
      refreshToken: await signRefreshToken(session.account, session),
    },
  };
}

export async function requireAuth(request: NextRequest, realm?: Realm) {
  const token = getBearerToken(request);
  if (!token) throw new AuthError('Требуется авторизация');

  const payload = await verifyToken(token, 'access').catch(() => {
    throw new AuthError('Токен недействителен или истёк');
  });

  if (realm && payload.realm !== realm) {
    throw new AuthError('Неверный раздел авторизации');
  }

  const session = await prisma.authSession.findFirst({
    where: {
      id: payload.sessionId,
      accountId: payload.sub!,
      realm: payload.realm,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    include: { account: true },
  });

  if (!session) throw new AuthError('Сессия отозвана');
  if (session.account.status !== AccountStatus.ACTIVE) throw new AuthError('Аккаунт заблокирован');
  if (session.account.accountVersion !== payload.accountVersion) {
    throw new AuthError('Сессия устарела, войдите заново');
  }

  return { account: session.account, session, payload };
}

export async function refreshSession(refreshToken: string) {
  const payload = await verifyToken(refreshToken, 'refresh').catch(() => {
    throw new AuthError('Refresh-токен недействителен');
  });

  const session = await prisma.authSession.findFirst({
    where: {
      id: payload.sessionId,
      accountId: payload.sub!,
      realm: payload.realm,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    include: { account: true },
  });

  if (!session) throw new AuthError('Сессия не найдена');
  if (session.account.status !== AccountStatus.ACTIVE) throw new AuthError('Аккаунт заблокирован');
  if (session.account.accountVersion !== payload.accountVersion) {
    throw new AuthError('Сессия устарела');
  }

  return {
    account: session.account,
    session,
    tokens: {
      accessToken: await signAccessToken(session.account, session),
      refreshToken: await signRefreshToken(session.account, session),
    },
  };
}
