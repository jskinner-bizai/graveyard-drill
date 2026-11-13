<!-- FICTIONAL RUNBOOK — for testing and demo purposes only. No real infrastructure. -->

# Cache Flush Drill

This runbook covers flushing the in-memory cache layer for the fictional
`graveyard-app` service when stale data is causing incorrect responses.

The sample rehearsal scenario intentionally omits `cache-flush-permission`,
which causes the rehearsal to block at step 3. This demonstrates the blocked
rehearsal behaviour.

**Sample scenario (nominal-cache-flush):**

| Available resources | Confirmed assumptions |
|---|---|
| cache-host-reachable | ops-team-notified |
| app-read-only-mode | |

Note: `cache-flush-permission` is intentionally absent from this scenario.

---

## Check current cache hit rate

Connect to `cache.graveyard.internal` on port 6379 and retrieve the info stats:

```
redis-cli -h cache.graveyard.internal INFO stats | grep keyspace_hits
```

Record the current hit rate. If it is above 90%, the flush may cause a temporary
spike in database load. Confirm with the database engineer before continuing.

Required: `cache-host-reachable` (resource)

## Enable read-only mode on the application

Before flushing, put `graveyard-app` into read-only mode so that clients receive
a clear degraded-service response rather than stale data.

Flip the `APP_READ_ONLY` flag in `config.graveyard.internal` to `true` and wait
30 seconds for the rollout to propagate.

Required: `app-read-only-mode` (resource), `ops-team-notified` (assumption)

## Obtain flush permission from the on-call lead

The cache flush must be explicitly authorised by the on-call lead before execution.
Record the authorisation in the incident thread with the approver name and timestamp.

Required: `cache-flush-permission` (resource)

**This step is intentionally missing from the sample scenario.
A rehearsal using that scenario will block here.**

## Flush the cache

On `cache.graveyard.internal`, run the flush command:

```
redis-cli -h cache.graveyard.internal FLUSHDB ASYNC
```

Verify that the keyspace size drops to zero before proceeding.

Required: `cache-host-reachable` (resource), `cache-flush-permission` (resource)
