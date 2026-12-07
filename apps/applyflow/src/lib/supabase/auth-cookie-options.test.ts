import { describe, expect, it } from "vitest";

import {
  resolveApplyFlowAuthCookieOptions,
  resolveBrowserAuthCookieOptions,
  resolveMiddlewareAuthCookieOptions,
  resolveServerAuthCookieOptions,
  shouldUseSecureAuthCookies,
} from "./auth-cookie-options";

describe("shouldUseSecureAuthCookies", () => {
  it("enables Secure for https request protocol", () => {
    expect(shouldUseSecureAuthCookies({ requestProtocol: "https:" })).toBe(true);
    expect(shouldUseSecureAuthCookies({ requestProtocol: "HTTPS" })).toBe(true);
  });

  it("disables Secure for http request protocol even on Vercel marker", () => {
    expect(
      shouldUseSecureAuthCookies({
        requestProtocol: "http:",
        vercel: "1",
        publicOrigin: "https://devflow-applyflow.vercel.app",
      }),
    ).toBe(false);
  });

  it("uses canonical public origin when request protocol is absent", () => {
    expect(
      shouldUseSecureAuthCookies({
        publicOrigin: "https://devflow-applyflow.vercel.app",
      }),
    ).toBe(true);
    expect(
      shouldUseSecureAuthCookies({
        publicOrigin: "http://127.0.0.1:3011",
      }),
    ).toBe(false);
  });

  it("treats platform VERCEL marker as HTTPS when no protocol/origin", () => {
    expect(shouldUseSecureAuthCookies({ vercel: "1" })).toBe(true);
    expect(shouldUseSecureAuthCookies({ vercel: "true" })).toBe(true);
  });

  it("defaults to insecure for local unconfigured env", () => {
    expect(shouldUseSecureAuthCookies({})).toBe(false);
    expect(shouldUseSecureAuthCookies({ vercel: "" })).toBe(false);
  });

  it("ignores malformed public origin and falls through", () => {
    expect(shouldUseSecureAuthCookies({ publicOrigin: "not-a-url" })).toBe(false);
    expect(
      shouldUseSecureAuthCookies({ publicOrigin: "not-a-url", vercel: "1" }),
    ).toBe(true);
  });
});

describe("resolveApplyFlowAuthCookieOptions", () => {
  it("preserves Lax and non-HttpOnly while toggling Secure", () => {
    const https = resolveApplyFlowAuthCookieOptions({ requestProtocol: "https:" });
    expect(https).toEqual({
      path: "/",
      sameSite: "lax",
      httpOnly: false,
      secure: true,
    });

    const http = resolveApplyFlowAuthCookieOptions({ requestProtocol: "http:" });
    expect(http).toEqual({
      path: "/",
      sameSite: "lax",
      httpOnly: false,
      secure: false,
    });
  });
});

describe("environment helpers", () => {
  it("resolveServerAuthCookieOptions uses public origin and Vercel", () => {
    expect(
      resolveServerAuthCookieOptions({
        NEXT_PUBLIC_APPLYFLOW_URL: "https://devflow-applyflow.vercel.app",
      }).secure,
    ).toBe(true);
    expect(
      resolveServerAuthCookieOptions({
        NEXT_PUBLIC_APPLYFLOW_URL: "http://127.0.0.1:3011",
      }).secure,
    ).toBe(false);
    expect(resolveServerAuthCookieOptions({ VERCEL: "1" }).secure).toBe(true);
  });

  it("resolveMiddlewareAuthCookieOptions prefers request protocol", () => {
    expect(
      resolveMiddlewareAuthCookieOptions("http:", {
        VERCEL: "1",
        NEXT_PUBLIC_APPLYFLOW_URL: "https://example.com",
      }).secure,
    ).toBe(false);
    expect(
      resolveMiddlewareAuthCookieOptions("https:", {
        NEXT_PUBLIC_APPLYFLOW_URL: "http://127.0.0.1:3011",
      }).secure,
    ).toBe(true);
  });

  it("resolveBrowserAuthCookieOptions uses window protocol when present", () => {
    const previous = globalThis.window;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { location: { protocol: "https:" } },
    });
    try {
      expect(resolveBrowserAuthCookieOptions({}).secure).toBe(true);
    } finally {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: previous,
      });
    }
  });
});
