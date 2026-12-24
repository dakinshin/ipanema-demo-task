'use client';

import type { Realm } from '@prisma/client';

type StoredTokens = {
  accessToken: string;
  refreshToken: string;
};

const accessKey = (realm: Realm) => `auth.${realm.toLowerCase()}.accessToken`;
const refreshKey = (realm: Realm) => `auth.${realm.toLowerCase()}.refreshToken`;

export function saveTokens(realm: Realm, tokens: StoredTokens) {
  localStorage.setItem(accessKey(realm), tokens.accessToken);
  localStorage.setItem(refreshKey(realm), tokens.refreshToken);
}

export function getTokens(realm: Realm): StoredTokens | null {
  const accessToken = localStorage.getItem(accessKey(realm));
  const refreshToken = localStorage.getItem(refreshKey(realm));
  return accessToken && refreshToken ? { accessToken, refreshToken } : null;
}

export function clearTokens(realm: Realm) {
  localStorage.removeItem(accessKey(realm));
  localStorage.removeItem(refreshKey(realm));
}

async function refreshTokens(realm: Realm) {
  const tokens = getTokens(realm);
  if (!tokens) return null;

  const response = await fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken: tokens.refreshToken }),
  });

  if (!response.ok) {
    clearTokens(realm);
    return null;
  }

  const data = await response.json();
  saveTokens(realm, data.tokens);
  return data.tokens as StoredTokens;
}

export async function realmFetch<T>(
  realm: Realm,
  input: string,
  init: RequestInit = {},
  retry = true,
): Promise<T> {
  const tokens = getTokens(realm);
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  if (tokens?.accessToken) headers.set('authorization', `Bearer ${tokens.accessToken}`);

  const response = await fetch(input, { ...init, headers, cache: 'no-store' });

  if (response.status === 401 && retry) {
    const refreshed = await refreshTokens(realm);
    if (refreshed) return realmFetch<T>(realm, input, init, false);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data as T;
}

export async function publicFetch<T>(input: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const clientTokens = getTokens('CLIENT');
  if (clientTokens?.accessToken) headers.set('authorization', `Bearer ${clientTokens.accessToken}`);

  const response = await fetch(input, { ...init, headers, cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data as T;
}
