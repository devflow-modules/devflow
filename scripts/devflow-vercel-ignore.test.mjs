import assert from "node:assert/strict";
import test from "node:test";

import {
  childEnvWithoutPreviousSha,
  decideDevflowVercelIgnore,
  ignoreExitCode,
  resolveWorkspacePackageName,
} from "./devflow-vercel-ignore.mjs";

test("drops the previous SHA so turbo does not collapse the filter range", () => {
  const env = childEnvWithoutPreviousSha({
    VERCEL: "1",
    VERCEL_GIT_PREVIOUS_SHA: "18cf66203510e0f3d37917833b5fd41a601fba6a",
    TURBO_FORCE: "true",
    PATH: "kept",
  });
  assert.equal(env.VERCEL, "1");
  assert.equal(env.PATH, "kept");
  assert.equal("VERCEL_GIT_PREVIOUS_SHA" in env, false);
  assert.equal("TURBO_FORCE" in env, false);
});

test("skips only when the affected package list is empty", () => {
  assert.equal(ignoreExitCode([]), 0);
  assert.equal(ignoreExitCode(["applyflow"]), 1);
  assert.equal(ignoreExitCode(["@devflow/app-whatsapp-platform"]), 1);
  assert.equal(ignoreExitCode(undefined), 1);
});

test("resolves the workspace package from argv or env", () => {
  assert.deepEqual(resolveWorkspacePackageName(["@devflow/app-whatsapp-platform"]), {
    ok: true,
    name: "@devflow/app-whatsapp-platform",
  });
  assert.deepEqual(
    resolveWorkspacePackageName([], { DEVFLOW_VERCEL_IGNORE_PACKAGE: "applyflow" }),
    { ok: true, name: "applyflow" },
  );
  assert.equal(resolveWorkspacePackageName([]).ok, false);
  assert.equal(resolveWorkspacePackageName(["bad;name"]).ok, false);
});

test("builds when the package name is missing", () => {
  const result = decideDevflowVercelIgnore({
    argv: [],
    env: {},
    affectedPackagesForSha() {
      throw new Error("should not run");
    },
  });
  assert.equal(result.exitCode, 1);
  assert.match(result.message, /missing_package|building/);
});

test("builds when the previous SHA is missing", () => {
  const result = decideDevflowVercelIgnore({
    argv: ["@devflow/app-whatsapp-platform"],
    env: {},
    affectedPackagesForSha() {
      throw new Error("should not run");
    },
  });
  assert.equal(result.exitCode, 1);
  assert.match(result.message, /previous SHA missing/);
});

test("builds when the previous SHA is absent from the clone", () => {
  const result = decideDevflowVercelIgnore({
    argv: ["@devflow/app-whatsapp-platform"],
    env: { VERCEL_GIT_PREVIOUS_SHA: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" },
    shaExistsFor: () => false,
    affectedPackagesForSha() {
      throw new Error("should not run");
    },
  });
  assert.equal(result.exitCode, 1);
  assert.match(result.message, /not in this clone/);
});

test("skips when turbo reports no affected packages", () => {
  const result = decideDevflowVercelIgnore({
    argv: ["@devflow/app-whatsapp-platform"],
    env: { VERCEL_GIT_PREVIOUS_SHA: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" },
    shaExistsFor: () => true,
    affectedPackagesForSha: () => [],
  });
  assert.equal(result.exitCode, 0);
  assert.match(result.message, /unaffected, skip/);
});

test("builds when turbo reports the workspace package", () => {
  const result = decideDevflowVercelIgnore({
    argv: ["@devflow/app-whatsapp-platform"],
    env: { VERCEL_GIT_PREVIOUS_SHA: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" },
    shaExistsFor: () => true,
    affectedPackagesForSha: () => ["@devflow/app-whatsapp-platform"],
  });
  assert.equal(result.exitCode, 1);
  assert.match(result.message, /dependency changed, building/);
});

test("builds when turbo comparison fails", () => {
  const result = decideDevflowVercelIgnore({
    argv: ["applyflow"],
    env: { VERCEL_GIT_PREVIOUS_SHA: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" },
    shaExistsFor: () => true,
    affectedPackagesForSha() {
      throw new Error("turbo exploded");
    },
  });
  assert.equal(result.exitCode, 1);
  assert.match(result.message, /turbo comparison failed/);
  assert.equal(result.detail, "turbo exploded");
});
