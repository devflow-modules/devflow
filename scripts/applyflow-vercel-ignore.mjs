#!/usr/bin/env node
/**
 * ApplyFlow-specific wrapper around the shared DevFlow Vercel ignore helper.
 *
 * Live Vercel project command (unchanged):
 *   cd ../.. && node scripts/applyflow-vercel-ignore.mjs
 *
 * Prefer the shared entrypoint for new products:
 *   cd ../.. && node scripts/devflow-vercel-ignore.mjs <workspace-package-name>
 */
import { pathToFileURL } from "node:url";

import {
  childEnvWithoutPreviousSha,
  decideDevflowVercelIgnore,
  ignoreExitCode,
  resolveWorkspacePackageName,
} from "./devflow-vercel-ignore.mjs";

export { childEnvWithoutPreviousSha, ignoreExitCode, resolveWorkspacePackageName };

function main() {
  const result = decideDevflowVercelIgnore({
    argv: ["applyflow"],
    env: process.env,
  });
  const message = result.message.replace(/^devflow-vercel-ignore:/, "applyflow-vercel-ignore:");
  console.log(message);
  if (result.detail) console.error(result.detail);
  process.exit(result.exitCode);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
