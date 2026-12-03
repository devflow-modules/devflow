#!/usr/bin/env node
/**
 * Shared Vercel Ignored Build Step for DevFlow monorepo products.
 *
 * Replaces always-build commands such as `exit 1` and avoids `npx turbo-ignore`,
 * which keeps `VERCEL_GIT_PREVIOUS_SHA` in the child environment and can collapse
 * the turbo filter range to an empty package list even when the product changed.
 *
 * Exit 0 skips the deployment. Any other status builds.
 * Missing previous SHA, missing git object, turbo failure, or missing package
 * argument all build (fail open for detection, never silent skip).
 *
 * Usage from a Vercel project whose Root Directory is an app folder:
 *   cd ../.. && node scripts/devflow-vercel-ignore.mjs <workspace-package-name>
 *
 * Examples:
 *   cd ../.. && node scripts/devflow-vercel-ignore.mjs applyflow
 *   cd ../.. && node scripts/devflow-vercel-ignore.mjs @devflow/app-whatsapp-platform
 *   cd ../.. && node scripts/devflow-vercel-ignore.mjs @devflow/app-financeiro
 *   cd ../.. && node scripts/devflow-vercel-ignore.mjs devflow
 */
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const TURBO_SPEC = "turbo@2.8.17";
const PACKAGE_NAME_PATTERN = /^[@a-zA-Z0-9][@a-zA-Z0-9._/-]*$/;

export function childEnvWithoutPreviousSha(env) {
  const next = { ...env };
  delete next.VERCEL_GIT_PREVIOUS_SHA;
  delete next.TURBO_FORCE;
  return next;
}

/** Exit 0 only when turbo reports no affected packages. Missing data builds. */
export function ignoreExitCode(packages) {
  if (!Array.isArray(packages)) return 1;
  return packages.length === 0 ? 0 : 1;
}

export function resolveWorkspacePackageName(argv = process.argv.slice(2), env = process.env) {
  const fromArg = typeof argv[0] === "string" ? argv[0].trim() : "";
  const fromEnv = typeof env.DEVFLOW_VERCEL_IGNORE_PACKAGE === "string"
    ? env.DEVFLOW_VERCEL_IGNORE_PACKAGE.trim()
    : "";
  const name = fromArg || fromEnv;
  if (!name) return { ok: false, reason: "missing_package" };
  if (!PACKAGE_NAME_PATTERN.test(name)) return { ok: false, reason: "invalid_package" };
  return { ok: true, name };
}

function previousSha(env = process.env) {
  const sha = env.VERCEL_GIT_PREVIOUS_SHA ?? "";
  return /^[0-9a-f]{40}$/i.test(sha) ? sha : null;
}

function shaExists(sha) {
  try {
    execFileSync("git", ["cat-file", "-e", `${sha}^{commit}`], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function turboArgs(workspace, sha, env = process.env) {
  const filter = `--filter=${workspace}...[${sha}]`;
  const task = ["run", "build", filter, "--dry=json"];
  const turboBin = env.DEVFLOW_TURBO_BIN || env.APPLYFLOW_TURBO_BIN;
  if (turboBin) return { command: turboBin, args: task };
  try {
    const require = createRequire(path.join(process.cwd(), "package.json"));
    const shim = require.resolve("turbo/bin/turbo");
    return { command: process.execPath, args: [shim, ...task] };
  } catch {
    return { command: "npx", args: ["-y", TURBO_SPEC, ...task] };
  }
}

function affectedPackages(workspace, sha, env = process.env) {
  const { command, args } = turboArgs(workspace, sha, env);
  const stdout = execFileSync(command, args, {
    env: childEnvWithoutPreviousSha(env),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    stdio: ["ignore", "pipe", "inherit"],
  });
  const parsed = JSON.parse(stdout.slice(stdout.indexOf("{")));
  return parsed.packages;
}

export function decideDevflowVercelIgnore({
  argv = process.argv.slice(2),
  env = process.env,
  affectedPackagesForSha = affectedPackages,
  shaExistsFor = shaExists,
} = {}) {
  const workspace = resolveWorkspacePackageName(argv, env);
  if (!workspace.ok) {
    return {
      exitCode: 1,
      message: `devflow-vercel-ignore: package name ${workspace.reason}, building`,
    };
  }

  const sha = previousSha(env);
  if (!sha) {
    return {
      exitCode: 1,
      message: `devflow-vercel-ignore: previous SHA missing for ${workspace.name}, building`,
      workspace: workspace.name,
    };
  }
  if (!shaExistsFor(sha)) {
    return {
      exitCode: 1,
      message: `devflow-vercel-ignore: previous SHA is not in this clone for ${workspace.name}, building`,
      workspace: workspace.name,
      previousSha: sha,
    };
  }

  let packages;
  try {
    packages = affectedPackagesForSha(workspace.name, sha, env);
  } catch (error) {
    return {
      exitCode: 1,
      message: `devflow-vercel-ignore: turbo comparison failed for ${workspace.name}, building`,
      detail: error instanceof Error ? error.message : "turbo failed",
      workspace: workspace.name,
      previousSha: sha,
    };
  }

  const exitCode = ignoreExitCode(packages);
  return {
    exitCode,
    message:
      exitCode === 0
        ? `devflow-vercel-ignore: ${workspace.name} is unaffected, skip`
        : `devflow-vercel-ignore: ${workspace.name} or a dependency changed, building`,
    workspace: workspace.name,
    previousSha: sha,
    packages: Array.isArray(packages) ? packages : null,
  };
}

function main() {
  const result = decideDevflowVercelIgnore();
  console.log(result.message);
  if (result.detail) console.error(result.detail);
  process.exit(result.exitCode);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
