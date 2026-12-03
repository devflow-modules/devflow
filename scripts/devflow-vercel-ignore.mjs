#!/usr/bin/env node
/**
 * Shared Vercel Ignored Build Step for DevFlow monorepo products.
 *
 * Replaces always-build commands such as `exit 1` and avoids `npx turbo-ignore`,
 * which keeps `VERCEL_GIT_PREVIOUS_SHA` in the child environment and can collapse
 * the turbo filter range to an empty package list even when the product changed.
 *
 * Decision order:
 * 1. Missing/invalid inputs → build
 * 2. Global monorepo files changed → build
 * 3. turbo dry-run reports the workspace closure → build
 * 4. If turbo reports empty, confirm with git path diff over the package and its
 *    workspace dependencies; any hit → build (guards false skips)
 * 5. Only then skip
 *
 * Exit 0 skips the deployment. Any other status builds.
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

/** Exit 0 only when the detector proves the package graph is untouched. */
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
  // Prefer the root dry-run object. Walking backward from "packages" can stop on a
  // nested object because turbo pretty-prints globalCacheInputs before packages.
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
      if (typeof depRange === "string" && depRange.startsWith("workspace:")) {
        queue.push(depName);
      } else if (byName.has(depName)) {
        queue.push(depName);
      }
    }
  }
  return [...dirs];
}

function changedFilesSince(sha) {
  // Compare trees directly against the previous deployment SHA. Three-dot
  // notation is reserved for merge-base style PR diffs and can hide files when
  // histories diverge.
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
        // Root package owns repository-level files that are not in apps/ or packages/.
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
    stdio: ["ignore", "pipe", "inherit"],
  });
  return parseTurboDryPackages(stdout);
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

  let files;
  try {
    files = changedFilesSinceSha(sha);
  } catch (error) {
    return {
      exitCode: 1,
      message: `devflow-vercel-ignore: git diff failed for ${workspace.name}, building`,
      detail: error instanceof Error ? error.message : "git diff failed",
      workspace: workspace.name,
      previousSha: sha,
    };
  }

  if (globalMonorepoFilesChanged(files)) {
    return {
      exitCode: 1,
      message: `devflow-vercel-ignore: global monorepo files changed for ${workspace.name}, building`,
      workspace: workspace.name,
      previousSha: sha,
      changedFiles: files,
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

  if (!Array.isArray(packages)) {
    return {
      exitCode: 1,
      message: `devflow-vercel-ignore: turbo output unparseable for ${workspace.name}, building`,
      workspace: workspace.name,
      previousSha: sha,
    };
  }

  if (packages.length > 0) {
    return {
      exitCode: 1,
      message: `devflow-vercel-ignore: ${workspace.name} or a dependency changed, building`,
      workspace: workspace.name,
      previousSha: sha,
      packages,
    };
  }

  const closure = dependencyClosureFor(workspace.name, cwd);
  if (!closure) {
    return {
      exitCode: 1,
      message: `devflow-vercel-ignore: workspace package ${workspace.name} not found, building`,
      workspace: workspace.name,
      previousSha: sha,
    };
  }

  if (pathsTouched(files, closure)) {
    return {
      exitCode: 1,
      message: `devflow-vercel-ignore: git path fallback detected changes for ${workspace.name}, building`,
      workspace: workspace.name,
      previousSha: sha,
      packages,
      closure,
    };
  }

  return {
    exitCode: 0,
    message: `devflow-vercel-ignore: ${workspace.name} is unaffected, skip`,
    workspace: workspace.name,
    previousSha: sha,
    packages,
    closure,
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
