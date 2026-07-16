import { NextRequest, NextResponse } from 'next/server'
import {
  AUTH_COOKIE_NAME,
  isAuthenticationConfigured,
  isAuthenticationDisabled,
  verifySessionToken
} from '@/lib/auth/session'

const PUBLIC_PATHS = ['/unlock', '/api/health', '/manifest.json']

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if (PUBLIC_PATHS.includes(pathname)) {
    if (pathname === '/unlock' && (await verifySessionToken(request.cookies.get(AUTH_COOKIE_NAME)?.value))) {
      return NextResponse.redirect(new URL('/', request.url))
    }
    return NextResponse.next()
  }

  if (isAuthenticationDisabled()) return NextResponse.next()
  if (!isAuthenticationConfigured()) {
    return new NextResponse('Authentication is not configured. Set LOCK_PASSWORD and a 32+ character SESSION_SECRET.', {
      status: 503,
      headers: { 'content-type': 'text/plain; charset=utf-8' }
    })
  }

  if (await verifySessionToken(request.cookies.get(AUTH_COOKIE_NAME)?.value)) return NextResponse.next()

  const unlockUrl = new URL('/unlock', request.url)
  unlockUrl.searchParams.set('next', `${pathname}${search}`)
  return NextResponse.redirect(unlockUrl)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico)$).*)']
}
