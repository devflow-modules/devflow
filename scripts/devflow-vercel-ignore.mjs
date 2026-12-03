#!/usr/bin/env node
/**
 * Shared Vercel Ignored Build Step for DevFlow monorepo products.
 *
 * Replaces always-build commands such as `exit 1` and avoids `npx turbo-ignore`,
 * which keeps `VERCEL_GIT_PREVIOUS_SHA` in the child environment and can collapse
 * the turbo filter range to an empty package list even when the product changed.
 *
 * Classification:
 * - SKIP (exit 0): workspace file impact is absent in the package dependency closure
 * - BUILD (exit 1): workspace or global files changed for this product
 * - UNKNOWN (exit 1): impact cannot be determined; build to avoid false skips
 *
 * turbo dry-run can false-positive the root package and unrelated apps. When the
 * workspace closure is known, git path evidence is authoritative for SKIP/BUILD.
 * UNKNOWN never becomes SKIP.
 *
 * Usage from a Vercel project whose Root Directory is an app folder:
 *   cd ../.. && node scripts/devflow-vercel-ignore.mjs <workspace-package-name>
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const TURBO_SPEC = "turbo@2.8.17";
const PACKAGE_NAME_PATTERN = /^[@a-zA-Z0-9][@a-zA-Z0-9._/-]*$/;
const GLOBAL_BUILD_FILES = ["pnpm-lock.yaml", "pnpm-workspace.yaml", "turbo.json", "package.json"];

export function childEnvWithoutPreviousSha(env) {
  const next = { ...env };
  delete next.VERCEL_GIT_PREVIOUS_SHA;
  delete next.TURBO_FORCE;
  return next;
}

/** Exit 0 only for SKIP. BUILD and UNKNOWN both continue the Vercel build. */
export function ignoreExitCode(packages) {
  if (!Array.isArray(packages)) return 1;
  return packages.length === 0 ? 0 : 1;
}

export function resolveWorkspacePackageName(argv = process.argv.slice(2), env = process.env) {
  const fromArg = typeof argv[0] === "string" ? argv[0].trim() : "";
  const fromEnv =
    typeof env.DEVFLOW_VERCEL_IGNORE_PACKAGE === "string"
      ? env.DEVFLOW_VERCEL_IGNORE_PACKAGE.trim()
      : "";
  const name = fromArg || fromEnv;
  if (!name) return { ok: false, reason: "missing_package" };
  if (!PACKAGE_NAME_PATTERN.test(name)) return { ok: false, reason: "invalid_package" };
  return { ok: true, name };
}

export function parseTurboDryPackages(stdout) {
  if (typeof stdout !== "string" || stdout.length === 0) return null;
  const start = stdout.indexOf("{");
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < stdout.length; i += 1) {
    const ch = stdout[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === "\"") {
        inString = false;
      }
      continue;
    }
    if (ch === "\"") {
      inString = true;
      continue;
    }
    if (ch === "{") depth += 1;
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(stdout.slice(start, i + 1));
          return Array.isArray(parsed.packages) ? parsed.packages : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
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

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function workspacePackageEntries(cwd = process.cwd()) {
  const entries = [];
  const rootPkgPath = path.join(cwd, "package.json");
  if (fs.existsSync(rootPkgPath)) {
    const root = readJson(rootPkgPath);
    if (root.name) entries.push({ name: root.name, dir: ".", pkg: root });
  }
  for (const group of ["apps", "packages"]) {
    const groupDir = path.join(cwd, group);
    if (!fs.existsSync(groupDir)) continue;
    for (const name of fs.readdirSync(groupDir)) {
      const pkgPath = path.join(groupDir, name, "package.json");
      if (!fs.existsSync(pkgPath)) continue;
      const pkg = readJson(pkgPath);
      if (!pkg.name) continue;
      entries.push({ name: pkg.name, dir: path.posix.join(group, name), pkg });
    }
  }
  return entries;
}

export function workspaceDependencyClosure(packageName, cwd = process.cwd()) {
  const entries = workspacePackageEntries(cwd);
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  if (!byName.has(packageName)) return null;

  const dirs = new Set();
  const queue = [packageName];
  const seen = new Set();
  while (queue.length > 0) {
    const current = queue.shift();
    if (seen.has(current)) continue;
    seen.add(current);
    const entry = byName.get(current);
    if (!entry) continue;
    dirs.add(entry.dir);
    const deps = {
      ...(entry.pkg.dependencies || {}),
      ...(entry.pkg.devDependencies || {}),
    };
    for (const [depName, depRange] of Object.entries(deps)) {
      if (!byName.has(depName)) continue;
      if (typeof depRange === "string" && (depRange.startsWith("workspace:") || byName.has(depName))) {
        queue.push(depName);
      }
    }
  }
  return [...dirs];
}

function changedFilesSince(sha) {
  const stdout = execFileSync("git", ["diff", "--name-only", sha, "HEAD"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function globalMonorepoFilesChanged(files) {
  return files.some((file) => GLOBAL_BUILD_FILES.includes(file));
}

export function pathsTouched(files, dirs) {
  const normalizedDirs = dirs.map((dir) => dir.replace(/\\/g, "/"));
  return files.some((file) => {
    const normalized = file.replace(/\\/g, "/");
    return normalizedDirs.some((dir) => {
      if (dir === ".") {
        return !normalized.startsWith("apps/") && !normalized.startsWith("packages/");
      }
      return normalized === dir || normalized.startsWith(`${dir}/`);
    });
  });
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
    stdio: ["ignore", "pipe", "pipe"],
  });
  return parseTurboDryPackages(stdout);
}

function result({
  classification,
  exitCode,
  message,
  workspace,
  previousSha: sha,
  packages = null,
  closure = null,
  changedFiles = null,
  detail = null,
}) {
  return {
    classification,
    exitCode,
    message,
    workspace,
    previousSha: sha,
    packages,
    closure,
    changedFiles,
    detail,
  };
}

export function decideDevflowVercelIgnore({
  argv = process.argv.slice(2),
  env = process.env,
  cwd = process.cwd(),
  affectedPackagesForSha = affectedPackages,
  shaExistsFor = shaExists,
  changedFilesSinceSha = changedFilesSince,
  dependencyClosureFor = workspaceDependencyClosure,
} = {}) {
  const workspace = resolveWorkspacePackageName(argv, env);
  if (!workspace.ok) {
    return result({
      classification: "UNKNOWN",
      exitCode: 1,
      message: `devflow-vercel-ignore: package name ${workspace.reason}, building (UNKNOWN)`,
    });
  }

  const sha = previousSha(env);
  if (!sha) {
    return result({
      classification: "UNKNOWN",
      exitCode: 1,
      message: `devflow-vercel-ignore: previous SHA missing for ${workspace.name}, building (UNKNOWN)`,
      workspace: workspace.name,
    });
  }
  if (!shaExistsFor(sha)) {
    return result({
      classification: "UNKNOWN",
      exitCode: 1,
      message: `devflow-vercel-ignore: previous SHA is not in this clone for ${workspace.name}, building (UNKNOWN)`,
      workspace: workspace.name,
      previousSha: sha,
    });
  }

  let files;
  try {
    files = changedFilesSinceSha(sha);
  } catch (error) {
    return result({
      classification: "UNKNOWN",
      exitCode: 1,
      message: `devflow-vercel-ignore: git diff failed for ${workspace.name}, building (UNKNOWN)`,
      detail: error instanceof Error ? error.message : "git diff failed",
      workspace: workspace.name,
      previousSha: sha,
    });
  }

  if (globalMonorepoFilesChanged(files)) {
    return result({
      classification: "BUILD",
      exitCode: 1,
      message: `devflow-vercel-ignore: global monorepo files changed for ${workspace.name}, building`,
      workspace: workspace.name,
      previousSha: sha,
      changedFiles: files,
    });
  }

  const closure = dependencyClosureFor(workspace.name, cwd);
  if (!closure) {
    return result({
      classification: "UNKNOWN",
      exitCode: 1,
      message: `devflow-vercel-ignore: workspace package ${workspace.name} not found, building (UNKNOWN)`,
      workspace: workspace.name,
      previousSha: sha,
      changedFiles: files,
    });
  }

  const gitHit = pathsTouched(files, closure);

  let packages = null;
  let turboFailed = false;
  let turboDetail = null;
  try {
    packages = affectedPackagesForSha(workspace.name, sha, env);
  } catch (error) {
    turboFailed = true;
    turboDetail = error instanceof Error ? error.message : "turbo failed";
  }

  if (gitHit) {
    return result({
      classification: "BUILD",
      exitCode: 1,
      message: `devflow-vercel-ignore: git path impact for ${workspace.name}, building`,
      workspace: workspace.name,
      previousSha: sha,
      packages: Array.isArray(packages) ? packages : null,
      closure,
      changedFiles: files,
      detail: turboFailed ? turboDetail : null,
    });
  }

  // Git path is clean for this closure. File impact is absent for the declared
  // workspace graph. Turbo is advisory: empty corroborates SKIP; non-empty is a
  // known false-positive class for the root package and unrelated apps; failure
  // does not create file impact by itself.
  if (turboFailed) {
    return result({
      classification: "SKIP",
      exitCode: 0,
      message: `devflow-vercel-ignore: git path closure clean for ${workspace.name}; turbo unavailable, skip`,
      detail: turboDetail,
      workspace: workspace.name,
      previousSha: sha,
      closure,
      changedFiles: files,
    });
  }

  if (!Array.isArray(packages)) {
    return result({
      classification: "SKIP",
      exitCode: 0,
      message: `devflow-vercel-ignore: git path closure clean for ${workspace.name}; turbo unparseable, skip`,
      workspace: workspace.name,
      previousSha: sha,
      closure,
      changedFiles: files,
    });
  }

  if (packages.length > 0) {
    return result({
      classification: "SKIP",
      exitCode: 0,
      message: `devflow-vercel-ignore: turbo reported ${workspace.name} but git path closure is clean, skip`,
      workspace: workspace.name,
      previousSha: sha,
      packages,
      closure,
      changedFiles: files,
    });
  }

  return result({
    classification: "SKIP",
    exitCode: 0,
    message: `devflow-vercel-ignore: ${workspace.name} is unaffected, skip`,
    workspace: workspace.name,
    previousSha: sha,
    packages,
    closure,
    changedFiles: files,
  });
}

function main() {
  const outcome = decideDevflowVercelIgnore();
  console.log(outcome.message);
  if (outcome.detail) console.error(outcome.detail);
  process.exit(outcome.exitCode);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
