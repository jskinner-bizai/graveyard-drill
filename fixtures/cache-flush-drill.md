<!-- FICTIONAL RUNBOOK: for testing and demo purposes only. No real infrastructure. -->

# Cache Flush Drill

This runbook covers flushing the in-memory cache layer for the fictional
`graveyard-app` service when stale data is causing incorrect responses.

---

## Check current cache hit rate

Connect to `cache.graveyard.internal` and retrieve the hit statistics:

```
cryptctl --host cache.graveyard.internal stats hits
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

## Flush the cache

On `cache.graveyard.internal`, run the flush command:

```
cryptctl --host cache.graveyard.internal flush --async
```

Verify that the keyspace size drops to zero before proceeding.

Required: `cache-host-reachable` (resource), `cache-flush-permission` (resource)
