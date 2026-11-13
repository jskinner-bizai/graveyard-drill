<!-- FICTIONAL RUNBOOK — for testing and demo purposes only. No real infrastructure. -->

# Database Failover Drill

This runbook covers promoting the read replica of the fictional `graveyarddb` cluster
to primary after the primary host becomes unresponsive.

**Dependencies to declare before rehearsal:**

| Name | Kind |
|---|---|
| replica-host-reachable | resource |
| primary-host-unresponsive | resource |
| replication-lag-below-threshold | resource |
| ops-team-paged | assumption |
| maintenance-window-active | assumption |

---

## Confirm primary is unresponsive

Ping `primary.graveyarddb.internal` three times. All three attempts must time out
before proceeding. Do not proceed if the primary responds on any attempt.

Required: `primary-host-unresponsive` (resource)

## Verify replication lag

Connect to `replica.graveyarddb.internal` on port 5432 and run:

```sql
SELECT now() - pg_last_xact_replay_timestamp() AS replication_lag;
```

Lag must be under 30 seconds. If it exceeds 30 seconds, pause and page the
on-call database engineer.

Required: `replica-host-reachable` (resource), `replication-lag-below-threshold` (resource)

## Notify the team before promoting

Send a message to the `#incidents` channel in Slack (fictional: `tombstone.chat.internal`)
stating that failover is about to begin. Include the current timestamp and your name.
Do not promote until at least one other engineer acknowledges the message.

Required: `ops-team-paged` (assumption)

## Promote the replica to primary

On `replica.graveyarddb.internal`, run the promotion command:

```
pg_ctl promote -D /var/lib/postgresql/16/main
```

This command is listed here as inert text for reference only. Do not copy-paste
without verifying the data directory path for this environment.

Required: `replica-host-reachable` (resource), `maintenance-window-active` (assumption)

## Update the connection string

Update the `DB_PRIMARY_HOST` value in the fictional configuration store
`config.graveyarddb.internal` to point to the promoted replica's hostname.
Restart the application tier pods in the `graveyard-app` namespace.

Required: `replica-host-reachable` (resource)

## Verify writes are landing on the new primary

Run a small write test from the application health-check endpoint:

```
curl -s https://app.graveyard.internal/health/db-write
```

Expected response: `{"status":"ok","writable":true}`. If the response differs,
escalate immediately without attempting further changes.

Required: `replica-host-reachable` (resource)
