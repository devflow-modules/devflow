import { describe, expect, it } from "vitest";

import { APPLYFLOW_PRODUCTION_POOLER_HOST, APPLYFLOW_PRODUCTION_SUPABASE_PROJECT_REF } from "./db-target-guard";
import {
  ApplyFlowTestProcessIsolationError,
  assertApplyFlowTestProcessIsolated,
} from "./test-process-guard";

const LOCAL = {
  DATABASE_URL: "postgresql://applyflow:applyflow_local_dev@127.0.0.1:5434/applyflow",
  DIRECT_URL: "postgresql://applyflow:applyflow_local_dev@127.0.0.1:5434/applyflow",
  APPLYFLOW_DB_TARGET: "local",
  APPLYFLOW_THEIRSTACK_ENABLED: "false",
  APPLYFLOW_PERSISTENCE_V2: "true",
};

describe("assertApplyFlowTestProcessIsolated", () => {
  it("accepts an explicit local database with persistence available and TheirStack off", () => {
    expect(() => assertApplyFlowTestProcessIsolated({ ...LOCAL })).not.toThrow();
  });

  it("accepts a suite with no database URL", () => {
    expect(() => assertApplyFlowTestProcessIsolated({})).not.toThrow();
  });

  it("refuses the production pooler fingerprint without echoing the URL", () => {
    const url = `postgresql://postgres.${APPLYFLOW_PRODUCTION_SUPABASE_PROJECT_REF}:synthetic@${APPLYFLOW_PRODUCTION_POOLER_HOST}:6543/postgres`;
    let message = "";
    try {
      assertApplyFlowTestProcessIsolated({
        DATABASE_URL: url,
        DIRECT_URL: url,
        APPLYFLOW_DB_TARGET: "local",
      });
    } catch (error) {
      message = error instanceof Error ? error.message : "";
      expect(error).toBeInstanceOf(ApplyFlowTestProcessIsolationError);
    }
    expect(message).toMatch(/production pooler host fingerprint/);
    expect(message).not.toContain(url);
    expect(message).not.toContain("synthetic");
    expect(message).not.toContain(APPLYFLOW_PRODUCTION_SUPABASE_PROJECT_REF);
  });

  it("refuses a local URL when the test target flag is absent", () => {
    expect(() =>
      assertApplyFlowTestProcessIsolated({
        DATABASE_URL: LOCAL.DATABASE_URL,
        DIRECT_URL: LOCAL.DIRECT_URL,
      }),
    ).toThrow(/APPLYFLOW_DB_TARGET/);
  });

  it("refuses a Supabase auth host and a TheirStack credential by name only", () => {
    expect(() =>
      assertApplyFlowTestProcessIsolated({
        NEXT_PUBLIC_SUPABASE_URL: "https://example-project.supabase.co",
      }),
    ).toThrow(/Supabase auth host/);
    expect(() =>
      assertApplyFlowTestProcessIsolated({
        ...LOCAL,
        THEIRSTACK_API_KEY: "synthetic-key",
      }),
    ).toThrow(/THEIRSTACK_API_KEY/);
    expect(() =>
      assertApplyFlowTestProcessIsolated({
        ...LOCAL,
        APPLYFLOW_THEIRSTACK_ENABLED: "true",
      }),
    ).toThrow(/APPLYFLOW_THEIRSTACK_ENABLED/);
  });
});
