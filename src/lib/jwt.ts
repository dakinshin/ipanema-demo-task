import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import type { Account, AuthSession, Realm } from '@prisma/client';

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET || 'dev-only-secret-change-me-1234567890',
);

export type RealmTokenPayload = JWTPayload & {
  realm: Realm;
  type: 'access' | 'refresh';
  sessionId: string;
  accountVersion: number;
};

export async function signAccessToken(account: Account, session: AuthSession) {
  return new SignJWT({
    realm: account.realm,
    type: 'access',
    sessionId: session.id,
    accountVersion: account.accountVersion,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(account.id)
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(secret);
}

export async function signRefreshToken(account: Account, session: AuthSession) {
  return new SignJWT({
    realm: account.realm,
    type: 'refresh',
    sessionId: session.id,
    accountVersion: account.accountVersion,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(account.id)
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(secret);
}

export async function verifyToken(token: string, expectedType: 'access' | 'refresh') {
  const { payload } = await jwtVerify(token, secret);
  const typed = payload as RealmTokenPayload;

  if (typed.type !== expectedType || !typed.realm || !typed.sessionId || !typed.sub) {
    throw new Error('Invalid token payload');
  }

  return typed;
}
