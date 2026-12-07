/** Longest a stream stays open when its token says nothing of its expiry. */
const FALLBACK_MS = 30 * 60_000;

/**
 * Milliseconds until the bearer token of an `Authorization` header expires. The guard has already verified the token:
 * this only reads its `exp` claim, to end a long-lived answer with it.
 */
export function tokenLifetimeMs(authorization: string | undefined, now = Date.now()): number {
  const payload = authorization?.split(' ')[1]?.split('.')[1];
  if (!payload) return FALLBACK_MS;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: unknown };
    return typeof exp === 'number' ? Math.max(0, exp * 1000 - now) : FALLBACK_MS;
  } catch {
    return FALLBACK_MS;
  }
}
