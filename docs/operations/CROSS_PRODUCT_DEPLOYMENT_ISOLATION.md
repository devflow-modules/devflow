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

### Classification

| Class | Exit | Meaning |
|---|---|---|
| `SKIP` | 0 | Workspace file impact absent in the package dependency closure |
| `BUILD` | ≠0 | Global files or closure paths changed |
| `UNKNOWN` | ≠0 | Impact cannot be determined (missing SHA, missing package, git failure) |

`UNKNOWN` never becomes `SKIP`.

### Decision order

1. Invalid/missing package or previous SHA → `UNKNOWN` / build
2. Global monorepo files (`pnpm-lock.yaml`, `pnpm-workspace.yaml`, root `package.json`, `turbo.json`) → `BUILD`
3. Resolve workspace dependency closure; missing package → `UNKNOWN` / build
4. `git diff --name-only <previous> HEAD` over the closure → if hit, `BUILD`
5. turbo dry-run is advisory. When the git closure is clean:
   - empty turbo → `SKIP`
   - turbo reports the package anyway → `SKIP` (documented turbo false-positive override)
   - turbo unavailable/unparseable → `SKIP` only because git already proved the closure is clean

### Documented turbo false positives

Turbo 2.8 dry-run with `--filter=<pkg>...[<sha>]` can report:

- root package `devflow` when only `apps/*` files changed
- `applyflow` when only an unrelated shared package such as `billing-core` changed

These are tool limitations. The detector overrides them with the git path closure so they do not force unnecessary builds, without converting true `UNKNOWN` cases into skips.

## Proposed remote commands (authorization required)

Do not apply these from automation without an explicit human approval window.

WhatsApp:

```text
cd ../.. && node scripts/devflow-vercel-ignore.mjs @devflow/app-whatsapp-platform
```

Also set `enableAffectedProjectsDeployments: true` as defense in depth after the script is on the branch that Production builds from. Native skip and Ignored Build Step are complementary: native skip can avoid creating some deployments; the ignore command cancels a deployment that already entered `BUILDING`.

Financeiro:

```text
cd ../.. && node scripts/devflow-vercel-ignore.mjs @devflow/app-financeiro
```

Portal:

```text
node scripts/devflow-vercel-ignore.mjs devflow
```

Root Directory is `.`, so the portal command does not need `cd ../..`.

ApplyFlow: keep the existing remote command and wrapper unless a later change intentionally migrates it to the shared entrypoint.

Rollback for WhatsApp / Financeiro: restore Ignored Build Step to the previous value (`exit 1`) only if a false skip blocks a required production fix. Prefer fixing the detector over returning to always-build.

## Production drift (read-only snapshot)

| Project | Active Production SHA | Branch | Notes |
|---|---|---|---|
| WhatsApp | `cceb4d45` | `main` | Already at current `origin/main` tip |
| ApplyFlow | `3d01ba24` | `production` | Divergent by policy; merge to `main` must not move it |
| Portal | `4eb977b1` | `main` | **Behind** `origin/main` by dozens of commits / ~145 files |
| Financeiro | `4eb977b1` | `main` | **Behind** `origin/main` by the same accumulated main tip |

A Production build of Portal or Financeiro from current `main` is not a no-op redeploy. It would publish the accumulated delta since `4eb977b1`.

## Bootstrap safety

The governance commit that only adds the detector and this document does not change WhatsApp application source. With the current remote `exit 1`, merging that commit to `main` still builds WhatsApp, and can also Production-build Portal/Financeiro with accumulated drift.

### Supported temporary protection (no new script required)

Set Ignored Build Step to the Vercel “Don’t build anything” equivalent:

```text
exit 0
```

Semantics: the deployment may still be created, enters `BUILDING`, runs the ignore command, exits `0`, and is set to `CANCELED`. The Production alias does not move.

This command is autocontained and does not depend on files from the governance commit.

Alternatives considered:

| Option | Verdict |
|---|---|
| Temporary `exit 0` ignore | **Preferred** for bootstrap; reversible; cancels builds without pausing the project |
| Pause project | Blocks all new deployments including Preview; heavier; valid emergency brake |
| Native affected projects only | Insufficient alone while ignore remains `exit 1` |
| `git.deploymentEnabled: false` in `vercel.json` | Requires the file on the SHA being built; not safe as the first protection before governance lands |
| Point ignore at the new script before it exists on `main` | Forbidden; missing script must not skip |

### Activation sequence (authorization required; do not auto-run)

1. Snapshot current ignore / affected / production target SHA for each project.
2. Confirm no intentional Production publishes are in flight.
3. Set WhatsApp, Financeiro, and Portal Ignored Build Step to `exit 0`.
4. Verify the next git delivery for those projects cancels with ignore exit 0.
5. Merge the governance PR to `main` under that protection.
6. Confirm `scripts/devflow-vercel-ignore.mjs` exists on the merged SHA.
7. Switch WhatsApp and Financeiro ignore commands to the shared script; enable WhatsApp affected-project deployments.
8. Keep Portal on `exit 0` or switch to the shared detector only after an explicit Portal production-publish decision (accumulated drift).
9. Controlled ApplyFlow-only preview: WhatsApp/Financeiro must cancel; ApplyFlow may build.
10. Controlled positive test per product on a non-production path before removing temporary Portal protection.
11. Only then resume ApplyFlow PR integration (`#303` → `#304` → `#305`).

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

Exit `0` means skip. Exit `1` means build (`BUILD` or `UNKNOWN`).
