import {
  APPLYFLOW_PRODUCTION_POOLER_HOST_FINGERPRINT,
  classifyApplyFlowDbTarget,
  computeApplyFlowDbHostFingerprint,
  type ApplyFlowDbTargetEnv,
} from "./db-target-guard";

const PAID_PROVIDER_ENV_NAMES = [
  "THEIRSTACK_API_KEY",
  "APPLYFLOW_THEIRSTACK_API_KEY",
  "OPENAI_API_KEY",
  "NANGO_SECRET_KEY",
  "STRIPE_SECRET_KEY",
  "LIBRECHAT_API_KEY",
  "OPENCLAW_API_KEY",
] as const;

export class ApplyFlowTestProcessIsolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApplyFlowTestProcessIsolationError";
  }
}

function isSupabaseAuthHost(host: string): boolean {
  return (
    host === "supabase.co" ||
    host === "supabase.com" ||
    host.endsWith(".supabase.co") ||
    host.endsWith(".supabase.com")
  );
}

/**
 * Fail closed before Vitest imports product code.
 * Accepts only a missing database or an explicit local/ephemeral target.
 * Does not open a connection and does not echo credentials.
 */
export function assertApplyFlowTestProcessIsolated(env: NodeJS.ProcessEnv): void {
  const classification = classifyApplyFlowDbTarget(env as ApplyFlowDbTargetEnv);
  if (classification.dbHost !== "missing" && classification.dbHost !== "unparseable") {
    if (
      computeApplyFlowDbHostFingerprint(classification.dbHost) ===
      APPLYFLOW_PRODUCTION_POOLER_HOST_FINGERPRINT
    ) {
      throw new ApplyFlowTestProcessIsolationError(
        "ApplyFlow test process refused the production pooler host fingerprint.",
      );
    }
  }
  if (classification.kind !== "safe_local" && classification.kind !== "missing") {
    throw new ApplyFlowTestProcessIsolationError(
      `ApplyFlow test process refused database target (${classification.kind}: ${classification.reason}).`,
    );
  }
  if (classification.kind === "safe_local") {
    const target = env.APPLYFLOW_DB_TARGET?.trim().toLowerCase();
    if (target !== "local" && target !== "ephemeral") {
      throw new ApplyFlowTestProcessIsolationError(
        "ApplyFlow test process requires APPLYFLOW_DB_TARGET=local or ephemeral when a database URL is set.",
      );
    }
  }
  if (isSupabaseAuthHost(classification.supabaseHost)) {
    throw new ApplyFlowTestProcessIsolationError(
      "ApplyFlow test process refused a Supabase auth host.",
    );
  }
  const theirStack = env.APPLYFLOW_THEIRSTACK_ENABLED?.trim().toLowerCase();
  if (theirStack === "true" || theirStack === "1") {
    throw new ApplyFlowTestProcessIsolationError(
      "ApplyFlow test process refused APPLYFLOW_THEIRSTACK_ENABLED.",
    );
  }
  for (const name of PAID_PROVIDER_ENV_NAMES) {
    if (env[name]?.trim()) {
      throw new ApplyFlowTestProcessIsolationError(
        `ApplyFlow test process refused provider credential ${name}.`,
      );
    }
  }
}
