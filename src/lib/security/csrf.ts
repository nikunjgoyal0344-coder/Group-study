/**
 * Same-origin / CSRF guard for state-changing API routes.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  const configured = process.env.NEXT_PUBLIC_APP_URL

  // Non-browser calls without Origin are allowed only in local development/testing
  if (!origin) {
    return process.env.NODE_ENV !== 'production'
  }

  try {
    const originUrl = new URL(origin)
    if (host && originUrl.host === host) return true
    if (configured && originUrl.origin === new URL(configured).origin) return true
  } catch {
    return false
  }
  return false
}
