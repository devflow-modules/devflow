/**
 * Shared Supabase SSR cookie attributes for ApplyFlow auth.
 *
 * HttpOnly stays false: @supabase/ssr browser storage uses document.cookie.
 * SameSite=Lax matches library defaults and ApplyFlow CSRF posture.
 * Secure is enabled only when the effective request/origin/platform is HTTPS.
 */

export type ApplyFlowAuthCookieOptions = {
  path: "/";
  sameSite: "lax";
  httpOnly: false;
  secure: boolean;
};

export type ApplyFlowAuthCookieSecureInput = {
  /**
   * Protocol from a trusted request URL (`NextRequest.nextUrl.protocol`)
   * or `window.location.protocol` in the browser. Values like `https:` / `http:`.
   */
  requestProtocol?: string | null;
  /**
   * Canonical public origin from server-configured env (`NEXT_PUBLIC_APPLYFLOW_URL`).
   * Not taken from client-controlled headers.
   */
  publicOrigin?: string | null;
  /**
   * Platform marker injected by Vercel (`VERCEL=1`). TLS is terminated at the edge.
   * Do not confuse with client-spoofable headers.
   */
  vercel?: string | null;
};

function normalizeProtocol(raw: string | null | undefined): "https:" | "http:" | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "https:" || trimmed === "https") return "https:";
  if (trimmed === "http:" || trimmed === "http") return "http:";
  return null;
}

/**
 * Decide whether auth cookies must carry the Secure attribute.
 *
 * Priority:
 * 1. Explicit request/browser protocol (most precise for the current hop).
 * 2. Canonical public origin from env (ApplyFlow URL).
 * 3. Vercel platform marker (hosted deployments are HTTPS).
 * 4. Default false — keeps local `http://127.0.0.1` working.
 *
 * Intentionally ignores NODE_ENV and untrusted client headers such as
 * raw `x-forwarded-proto` without platform verification.
 */
export function shouldUseSecureAuthCookies(input: ApplyFlowAuthCookieSecureInput = {}): boolean {
  const fromRequest = normalizeProtocol(input.requestProtocol);
  if (fromRequest === "https:") return true;
  if (fromRequest === "http:") return false;

  const origin = input.publicOrigin?.trim();
  if (origin) {
    try {
      const protocol = normalizeProtocol(new URL(origin).protocol);
      if (protocol === "https:") return true;
      if (protocol === "http:") return false;
    } catch {
      // ignore malformed origin; fall through
    }
  }

  const vercel = input.vercel?.trim();
  if (vercel === "1" || vercel === "true") return true;

  return false;
}

export function resolveApplyFlowAuthCookieOptions(
  input: ApplyFlowAuthCookieSecureInput = {},
): ApplyFlowAuthCookieOptions {
  return {
    path: "/",
    sameSite: "lax",
    httpOnly: false,
    secure: shouldUseSecureAuthCookies(input),
  };
}

/** Browser helper: protocol from window when available. */
export function resolveBrowserAuthCookieOptions(
  env: NodeJS.ProcessEnv = process.env,
): ApplyFlowAuthCookieOptions {
  const requestProtocol =
    typeof window !== "undefined" ? window.location.protocol : null;
  return resolveApplyFlowAuthCookieOptions({
    requestProtocol,
    publicOrigin: env.NEXT_PUBLIC_APPLYFLOW_URL,
    vercel: env.VERCEL,
  });
}

/** Server Component / Route Handler helper (no request object). */
export function resolveServerAuthCookieOptions(
  env: NodeJS.ProcessEnv = process.env,
): ApplyFlowAuthCookieOptions {
  return resolveApplyFlowAuthCookieOptions({
    publicOrigin: env.NEXT_PUBLIC_APPLYFLOW_URL,
    vercel: env.VERCEL,
  });
}

/** Middleware helper: prefer NextRequest URL protocol. */
export function resolveMiddlewareAuthCookieOptions(
  requestProtocol: string,
  env: NodeJS.ProcessEnv = process.env,
): ApplyFlowAuthCookieOptions {
  return resolveApplyFlowAuthCookieOptions({
    requestProtocol,
    publicOrigin: env.NEXT_PUBLIC_APPLYFLOW_URL,
    vercel: env.VERCEL,
  });
}
