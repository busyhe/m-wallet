'use server'

import { cookies } from 'next/headers'
import { headers } from 'next/headers'
import {
  AUTH_COOKIE_MAX_AGE,
  AUTH_COOKIE_NAME,
  createSessionToken,
  isAuthenticationConfigured,
  isAuthenticationDisabled,
  verifySessionToken
} from '@/lib/auth/session'

const MAX_ATTEMPTS = 5
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000

interface AttemptRecord {
  count: number
  resetAt: number
}

const globalWithAttempts = globalThis as typeof globalThis & {
  __mwAuthAttempts?: Map<string, AttemptRecord>
}
const authAttempts = globalWithAttempts.__mwAuthAttempts ?? new Map<string, AttemptRecord>()
globalWithAttempts.__mwAuthAttempts = authAttempts

async function getClientKey(): Promise<string> {
  const requestHeaders = await headers()
  return requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() || requestHeaders.get('x-real-ip') || 'unknown'
}

function pruneAttempts(now: number): void {
  if (authAttempts.size < 10_000) return
  for (const [key, attempt] of authAttempts) {
    if (attempt.resetAt <= now) authAttempts.delete(key)
  }
  if (authAttempts.size >= 10_000) authAttempts.delete(authAttempts.keys().next().value ?? '')
}

async function passwordsMatch(candidate: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder()
  const [candidateHash, expectedHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(candidate)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected))
  ])
  const left = new Uint8Array(candidateHash)
  const right = new Uint8Array(expectedHash)
  let difference = left.length ^ right.length
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0)
  }
  return difference === 0
}

// Verify password and set auth cookie
export async function verifyPassword(password: string): Promise<boolean> {
  const correctPassword = process.env.LOCK_PASSWORD
  if (isAuthenticationDisabled()) return true
  if (!correctPassword || !isAuthenticationConfigured()) return false

  const clientKey = await getClientKey()
  const now = Date.now()
  pruneAttempts(now)
  const currentAttempt = authAttempts.get(clientKey)
  const attempt =
    !currentAttempt || currentAttempt.resetAt <= now ? { count: 0, resetAt: now + ATTEMPT_WINDOW_MS } : currentAttempt
  if (attempt.count >= MAX_ATTEMPTS) return false

  if (typeof password === 'string' && password.length <= 128 && (await passwordsMatch(password, correctPassword))) {
    authAttempts.delete(clientKey)
    const cookieStore = await cookies()
    cookieStore.set(AUTH_COOKIE_NAME, await createSessionToken(), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: AUTH_COOKIE_MAX_AGE,
      path: '/'
    })
    return true
  }
  authAttempts.set(clientKey, { count: attempt.count + 1, resetAt: attempt.resetAt })
  return false
}

// Check if user is authenticated
export async function checkAuth(): Promise<boolean> {
  if (isAuthenticationDisabled()) return true
  const cookieStore = await cookies()
  return verifySessionToken(cookieStore.get(AUTH_COOKIE_NAME)?.value)
}

// Logout (clear auth cookie)
export async function logout(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.delete(AUTH_COOKIE_NAME)
}
