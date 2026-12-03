import assert from "node:assert/strict";
import test from "node:test";

import {
  childEnvWithoutPreviousSha,
  decideDevflowVercelIgnore,
  globalMonorepoFilesChanged,
  ignoreExitCode,
  parseTurboDryPackages,
  pathsTouched,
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

test("parses turbo dry JSON even when logs precede the payload", () => {
  const compact = '• turbo 2.8.17\n{"packages":["applyflow"],"tasks":[]}';
  const pretty =
    '{\n  "globalCacheInputs": {\n    "environmentVariables": {\n      "specified": {\n        "env": []\n      }\n    }\n  },\n  "packages": [],\n  "tasks": []\n}\n';
  assert.deepEqual(parseTurboDryPackages(compact), ["applyflow"]);
  assert.deepEqual(parseTurboDryPackages(pretty), []);
  assert.equal(parseTurboDryPackages("not json"), null);
});

test("detects global monorepo file changes", () => {
  assert.equal(globalMonorepoFilesChanged(["apps/applyflow/src/x.ts"]), false);
  assert.equal(globalMonorepoFilesChanged(["pnpm-lock.yaml"]), true);
  assert.equal(globalMonorepoFilesChanged(["turbo.json"]), true);
});

test("path touch rules distinguish root from app packages", () => {
  assert.equal(pathsTouched(["docs/a.md"], ["."]), true);
  assert.equal(pathsTouched(["apps/applyflow/x.ts"], ["."]), false);
  assert.equal(pathsTouched(["packages/billing-core/x.ts"], ["packages/billing-core"]), true);
  assert.equal(pathsTouched(["packages/billing-core/x.ts"], ["apps/financeiro"]), false);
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

test("builds when global files changed even if turbo is empty", () => {
  const result = decideDevflowVercelIgnore({
    argv: ["@devflow/app-whatsapp-platform"],
    env: { VERCEL_GIT_PREVIOUS_SHA: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" },
    shaExistsFor: () => true,
    changedFilesSinceSha: () => ["pnpm-lock.yaml"],
    affectedPackagesForSha: () => [],
  });
  assert.equal(result.exitCode, 1);
  assert.match(result.message, /global monorepo files changed/);
});

test("builds via git path fallback when turbo reports empty", () => {
  const result = decideDevflowVercelIgnore({
    argv: ["@devflow/app-financeiro"],
    env: { VERCEL_GIT_PREVIOUS_SHA: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" },
    shaExistsFor: () => true,
    changedFilesSinceSha: () => ["packages/billing-core/src/index.ts"],
    affectedPackagesForSha: () => [],
    dependencyClosureFor: () => ["apps/financeiro", "packages/billing-core"],
  });
  assert.equal(result.exitCode, 1);
  assert.match(result.message, /git path fallback/);
});

test("skips when turbo and git path fallback are both clean", () => {
  const result = decideDevflowVercelIgnore({
    argv: ["@devflow/app-whatsapp-platform"],
    env: { VERCEL_GIT_PREVIOUS_SHA: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" },
    shaExistsFor: () => true,
    changedFilesSinceSha: () => ["apps/applyflow/src/x.ts"],
    affectedPackagesForSha: () => [],
    dependencyClosureFor: () => ["apps/whatsapp-platform", "packages/whatsapp-core"],
  });
  assert.equal(result.exitCode, 0);
  assert.match(result.message, /unaffected, skip/);
});

test("builds when turbo reports the workspace package", () => {
  const result = decideDevflowVercelIgnore({
    argv: ["@devflow/app-whatsapp-platform"],
    env: { VERCEL_GIT_PREVIOUS_SHA: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" },
    shaExistsFor: () => true,
    changedFilesSinceSha: () => ["apps/whatsapp-platform/src/x.ts"],
    affectedPackagesForSha: () => ["@devflow/app-whatsapp-platform"],
  });
  assert.equal(result.exitCode, 1);
  assert.match(result.message, /dependency changed, building/);
});
