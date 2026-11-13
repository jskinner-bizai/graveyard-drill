// fixtures.ts: fixture runbook text (imported as raw at build time) and sample scenarios.

import cacheFlushRaw from "../../../fixtures/cache-flush-drill.md?raw";
import dbFailoverRaw from "../../../fixtures/db-failover-drill.md?raw";
import type { Scenario } from "@graveyard-drill/engine";

export { cacheFlushRaw, dbFailoverRaw };

// Sample scenario for cache-flush-drill.
// Intentionally omits cache-flush-permission, causing rehearsal to block at step 3.
export const CACHE_FLUSH_SCENARIO: Scenario = {
  name: "nominal-cache-flush",
  availableResources: ["cache-host-reachable", "app-read-only-mode"],
  confirmedAssumptions: ["ops-team-notified"],
};

// Sample scenario for db-failover-drill.
// All dependencies satisfied; rehearsal completes.
export const DB_FAILOVER_SCENARIO: Scenario = {
  name: "full-failover",
  availableResources: [
    "replica-host-reachable",
    "primary-host-unresponsive",
    "replication-lag-below-threshold",
  ],
  confirmedAssumptions: ["ops-team-paged", "maintenance-window-active"],
};
