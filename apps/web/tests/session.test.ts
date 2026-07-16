import assert from 'node:assert/strict'
import test from 'node:test'
import { createSessionToken, verifySessionToken } from '../lib/auth/session.ts'

process.env.SESSION_SECRET = 'test-session-secret-that-is-longer-than-32-characters'

test('accepts a signed, unexpired session', async () => {
  const token = await createSessionToken(1_000)
  assert.equal(await verifySessionToken(token, 2_000), true)
})

test('rejects tampered and expired sessions', async () => {
  const token = await createSessionToken(1_000)
  assert.equal(await verifySessionToken(`${token}x`, 2_000), false)
  assert.equal(await verifySessionToken(token, 1_000 + 8 * 24 * 60 * 60 * 1000), false)
})
