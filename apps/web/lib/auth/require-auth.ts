import 'server-only'

import { cookies } from 'next/headers'
import { AUTH_COOKIE_NAME, isAuthenticationDisabled, verifySessionToken } from './session'

export class AuthenticationError extends Error {
  constructor() {
    super('Authentication required')
    this.name = 'AuthenticationError'
  }
}

export async function isAuthenticated(): Promise<boolean> {
  if (isAuthenticationDisabled()) return true
  const cookieStore = await cookies()
  return verifySessionToken(cookieStore.get(AUTH_COOKIE_NAME)?.value)
}

export async function requireAuth(): Promise<void> {
  if (!(await isAuthenticated())) throw new AuthenticationError()
}
