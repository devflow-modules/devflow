/**
 * Vitest setup: load apps/applyflow/.env.local (override) so a Production shell
 * cannot leak into tests, then refuse any non-local database or paid provider key.
 * Persistence V2 stays available for the F3.5 opt-in. The default suite turns the
 * flag off so unit tests do not require Postgres; it does not point them at a remote DB.
 */
import { assertApplyFlowTestProcessIsolated } from "../test-process-guard";
import { loadApplyFlowEnvLocalIfPresent } from "./f3-5-dev-environment";

loadApplyFlowEnvLocalIfPresent();
assertApplyFlowTestProcessIsolated(process.env);

if (process.env.APPLYFLOW_F3_5_E2E !== "1") {
  process.env.APPLYFLOW_PERSISTENCE_V2 = "false";
}
