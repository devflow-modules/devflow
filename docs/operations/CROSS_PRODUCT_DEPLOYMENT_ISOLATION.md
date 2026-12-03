# Cross-product deployment isolation

## Problem

The monorepo hosts multiple Vercel projects against the same GitHub repository. A merge that only changes ApplyFlow can still publish WhatsApp Platform Production when the WhatsApp project:

1. uses Production Branch `main`, and
2. configures Ignored Build Step as `exit 1` (always continue / never skip), and
3. disables native affected-project skipping (`enableAffectedProjectsDeployments: false`).

Incident evidence (read-only):

- GitHub deployment `8015806997` / Vercel `dpl_2rfry4Xj3hLL1iWLb4SwaCgfitUA`
- SHA `cceb4d4542fe3d822ca197153ba7de7c649463df` (merge of ApplyFlow PR #301)
- Log line: `Running "exit 1"` then a full WhatsApp production build
- Diff versus the previous WhatsApp production SHA touched only `apps/applyflow` and `packages/applyflow-core`

Detection failure and publish authorization are different decisions. A correct ignore command only answers “did this product’s graph change?”. Promoting ApplyFlow still must not silently authorize a WhatsApp production release.

## Verified remote settings (API read-only)

| Project | Production Branch | Root Directory | Ignored Build Step | Affected projects |
|---|---|---|---|---|
| `devflow` | `main` | `.` | unset | unset |
| `devflow-applyflow` | `production` | `apps/applyflow` | `cd ../.. && node scripts/applyflow-vercel-ignore.mjs` | enabled |
| `devflow-financeiro` | `main` | `apps/financeiro` | `exit 1` | unset |
| `devflow-whatsapp` | `main` | `apps/whatsapp-platform` | `exit 1` | disabled |

Exit code contract (Vercel): `0` skips / cancels the deployment; non-zero continues the build.

## Versioned detector

Shared script:

```bash
cd ../.. && node scripts/devflow-vercel-ignore.mjs <workspace-package-name>
```

Package names:

- ApplyFlow: `applyflow` (wrapper kept at `scripts/applyflow-vercel-ignore.mjs`)
- WhatsApp Platform: `@devflow/app-whatsapp-platform`
- Financeiro: `@devflow/app-financeiro`
- Portal: `devflow`

Behavior:

- Unsets `VERCEL_GIT_PREVIOUS_SHA` and `TURBO_FORCE` for the child turbo process.
- Builds when `pnpm-lock.yaml`, `pnpm-workspace.yaml`, root `package.json`, or `turbo.json` changed.
- Compares with `turbo run build --filter=<package>...[<previous-sha>] --dry=json`.
- If turbo reports an empty package list, confirms with `git diff --name-only <previous>...HEAD` over the package directory and its workspace dependency closure. Any hit builds.
- Skips only when turbo is empty and the git path fallback is also clean.
- Builds when the previous SHA is missing, absent from the clone, turbo fails, turbo output is unparseable, or the package name is missing/invalid.

This detector does not change Production Branch, feature flags, databases, or provider credentials.

## Proposed remote commands (authorization required)

Do not apply these from automation without an explicit human approval window.

WhatsApp:

```text
cd ../.. && node scripts/devflow-vercel-ignore.mjs @devflow/app-whatsapp-platform
```

Also set `enableAffectedProjectsDeployments: true` as defense in depth after the script is on the branch that Production builds from.

Financeiro:

```text
cd ../.. && node scripts/devflow-vercel-ignore.mjs @devflow/app-financeiro
```

Portal (optional, once validated):

```text
node scripts/devflow-vercel-ignore.mjs devflow
```

Rollback for WhatsApp / Financeiro: restore Ignored Build Step to the previous value (`exit 1`) only if a false skip blocks a required production fix. Prefer fixing the detector over returning to always-build.

## Bootstrap safety

The governance commit that only adds `scripts/devflow-vercel-ignore*.mjs` and this document does not change WhatsApp application source. With the current remote `exit 1`, merging that commit to `main` can still publish WhatsApp Production once.

Safer activation order:

1. Land the versioned script on `main` (accept one low-risk WhatsApp redeploy of unchanged app code, or schedule a maintenance window).
2. Change the WhatsApp Ignored Build Step to the shared script command.
3. Enable affected-project deployments on WhatsApp.
4. Confirm the next ApplyFlow-only preview/production candidate cancels WhatsApp with exit code 0.
5. Only then merge ApplyFlow PRs that must not publish WhatsApp.

Do not point the remote ignore command at a script path that does not yet exist on the Production Branch tip. A missing script must build, not skip.

## Local validation

```bash
node --test scripts/devflow-vercel-ignore.test.mjs scripts/applyflow-vercel-ignore.test.mjs
```

Impact dry-run (from repo root, with a known previous SHA):

```bash
# PowerShell
$env:VERCEL_GIT_PREVIOUS_SHA="<40-char-sha>"
node scripts/devflow-vercel-ignore.mjs @devflow/app-whatsapp-platform
echo $LASTEXITCODE
```

Exit `0` means skip. Exit `1` means build.
